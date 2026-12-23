
const Conversation = require("../Models/ConversationSchema");
const ConversationSummary = require("../Models/ConversationSummarySchema");
const LLMResponse = require("../Models/LLMResponse");
const UserQuery = require("../Models/UserQuerySchema");
const PublishArticle = require("../Models/PublishArticleSchema")
const { buildSystemPrompt, buildUserMessage, TITLE_RULES } = require("../Prompts/communityPrompts");
const ApiError = require("../utils/ApiError");
const createLLMContext = require("./contextService");
const conversationSummaryService = require("./conversationSummaryService");
const executeTransaction = require("./executeTransactionService");
const reserveGlobalTokens = require("./globalTpmBucketService");
const invokeLLM = require("./llmInvokeService");
const countsToken = require("./tokenizationService");
const htmlToText = require('../utils/htmlToText');
const { getQuickPrompt, buildArticleSystemPrompt } = require("../Prompts/articlePrompts");



function createNewChatPrompt(systemPrompt, message) {

    return {
        systemInstruction: {
            parts: [
                { text: systemPrompt }
            ]
        },

        contents: [
            {
                role: 'user',
                parts: [
                    { text: message }
                ]
            }
        ]
    };
}

async function newChatService(message, mode, userId, onChunk, onTitle, signal) {

    const internalController = new AbortController();
    const cancelGeneration = () => internalController.abort();

    if (signal?.aborted) internalController.abort();
    else signal?.addEventListener('abort', cancelGeneration, {
        once: true
    });

    const systemPrompt = buildSystemPrompt(mode);
    const correctMessage = buildUserMessage(message);
    const contentContext = createNewChatPrompt(systemPrompt, correctMessage);
    const titleContext = createNewChatPrompt(TITLE_RULES, message);

    try {

        const [contentTokens, titleTokens] = await Promise.all([
            countsToken(contentContext),
            countsToken(titleContext)
        ]);

        if (internalController.signal.aborted) return

        const result = await reserveGlobalTokens(contentTokens + titleTokens);
        if (!result.allowed) throw new ApiError(429, `AI service is busy. Please try again in ${result.remainingSeconds} seconds.`);

        const [generateContent, generateTitle] = await Promise.all([
            invokeLLM(contentContext, null, onChunk, true, internalController.signal),
            invokeLLM(titleContext, null, null, false, internalController.signal).then((title) => {
                onTitle(title)
                return title
            })
        ]);

        const conversation = await executeTransaction(async (session) => {

            const [newConversation] = await Conversation.create([{
                title: generateTitle,
                user: userId
            }], { session });

            await UserQuery.create([{
                conversationId: newConversation._id,
                user: userId,
                query: message
            }], { session });

            await LLMResponse.create([{
                conversationId: newConversation._id,
                user: userId,
                response: generateContent
            }], { session });

            return newConversation;
        })

        return conversation._id
    }

    catch (error) {
        internalController.abort()
        throw error
    }

    finally {
        signal?.removeEventListener('abort', cancelGeneration)
    }
}

async function conversationChatService(conversationId, userId, message, mode, onChunk, signal) {

    if (signal?.aborted) return;

    const isValidConversation = await Conversation.findOne({
        _id: conversationId,
        user: userId
    });

    if (!isValidConversation) {
        throw new ApiError(404, "conversation not found");
    }

    const context = await createLLMContext(
        conversationId,
        userId,
        message,
        mode
    );

    const queryTokens = await countsToken(context.context);

    if (queryTokens > 40000) {

        const summary = await conversationSummaryService(
            context.conversationHistory,
            conversationId,
            userId,
            signal
        );

        if (!summary || signal?.aborted) return;
        const updateContext = await createLLMContext(
            conversationId,
            userId,
            message,
            mode
        );

        const contextTokens = await countsToken(updateContext.context);

        if (signal?.aborted) return;
        const result = await reserveGlobalTokens(contextTokens);
        if (!result.allowed) throw new ApiError(429, `AI service is busy. Please try again in ${result.remainingSeconds} seconds.`);

        const response = await invokeLLM(
            updateContext.context,
            null,
            onChunk,
            true,
            signal
        );

        if (signal?.aborted) return;

        await executeTransaction(async (session) => {

            await UserQuery.create([{
                conversationId,
                user: userId,
                query: message
            }], { session });

            await LLMResponse.create([{
                conversationId,
                user: userId,
                response
            }], { session });

        });

        return;
    }

    if (signal?.aborted) return;
    const result = await reserveGlobalTokens(queryTokens);
    if (!result.allowed) throw new ApiError(429, `AI service is busy. Please try again in ${result.remainingSeconds} seconds.`);

    const response = await invokeLLM(
        context.context,
        null,
        onChunk,
        true,
        signal
    );

    if (signal?.aborted) return;

    await executeTransaction(async (session) => {

        await UserQuery.create([{
            conversationId,
            user: userId,
            query: message
        }], { session });

        await LLMResponse.create([{
            conversationId,
            user: userId,
            response
        }], { session });

    });
}

async function getConversationService(conversationId, userId) {

    const conversation = await Conversation.findOne({
        _id: conversationId,
        user: userId
    }).select("title createdAt");

    if (!conversation) {
        throw new ApiError(404, "Conversation not found");
    }

    const [queries, responses] = await Promise.all([
        UserQuery.find({
            conversationId,
            user: userId
        }).select("query createdAt"),

        LLMResponse.find({
            conversationId,
            user: userId
        }).select("response createdAt")
    ]);

    const messages = [
        ...queries.map((item) => ({
            role: "user",
            content: item.query,
            createdAt: item.createdAt
        })),

        ...responses.map((item) => ({
            role: "assistant",
            content: item.response,
            createdAt: item.createdAt
        }))
    ].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

    return {
        conversation,
        messages
    };
};

async function getConversationsService(userId) {
    const conversations = await Conversation.find({
        user: userId
    })
        .select("_id title")
        .sort({ updatedAt: -1 });

    return conversations;
};

async function deleteConversationService(conversationId, userId) {

    const conversation = await Conversation.findOne({
        _id: conversationId,
        user: userId
    });

    if (!conversation) {
        throw new ApiError(404, "Conversation not found");
    }

    await executeTransaction(async (session) => {

        await UserQuery.deleteMany(
            { conversationId, user: userId },
            { session }
        );

        await LLMResponse.deleteMany(
            { conversationId, user: userId },
            { session }
        );

        await ConversationSummary.deleteMany(
            { conversationId, user: userId },
            { session }
        );

        await Conversation.deleteOne(
            { _id: conversationId, user: userId },
            { session }
        );

    });

    return true;
};

async function articleAiService(
    articleId,
    query,
    history,
    option,
    onChunk,
    signal
) {

    const article = await PublishArticle.findById(articleId)
        .select("title content");

    if (!article) {
        throw new ApiError(404, "Article not found");
    }

    const articleText = htmlToText(article.content);

    if (!articleText) {
        throw new ApiError(400, "Article content is empty");
    }

    const quickPrompt = option ? getQuickPrompt(option) : null;
    const currentQuery = quickPrompt || query;

    if (!currentQuery?.trim()) {
        throw new ApiError(400, "Query is required");
    }

    const systemPrompt = buildArticleSystemPrompt({
        title: article.title,
        text: articleText
    });

    const context = {

        systemInstruction: {
            parts: [
                {
                    text: systemPrompt
                }
            ]
        },

        contents: [

            ...history.map((message) => ({
                role: message.role,
                parts: [
                    {
                        text: message.content
                    }
                ]
            })),

            {
                role: "user",
                parts: [
                    {
                        text: currentQuery
                    }
                ]
            }

        ]
    };

    const totalTokens = await countsToken(context);

    if (signal?.aborted) {
        throw new Error("Request aborted");
    }

    const reservation = await reserveGlobalTokens(totalTokens);

    if (!reservation.allowed) {
        throw new ApiError(
            429,
            `AI is busy. Please try again after ${Math.max(1, reservation.remainingSeconds)} seconds.`
        );
    }

    if (signal?.aborted) {
        throw new Error("Request aborted");
    }

    const response = await invokeLLM(
        context,
        null,
        onChunk,
        true,
        signal
    );

    return response;
}

module.exports = { newChatService, conversationChatService, getConversationService, getConversationsService, deleteConversationService, articleAiService }