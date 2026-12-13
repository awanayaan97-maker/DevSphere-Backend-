
const Conversation = require("../Models/ConversationSchema");
const LLMResponse = require("../Models/LLMResponse");
const UserQuery = require("../Models/UserQuerySchema");
const { buildSystemPrompt, buildUserMessage, TITLE_RULES } = require("../Prompts/communityPrompts");
const ApiError = require("../utils/ApiError");
const createLLMContext = require("./contextService");
const conversationSummaryService = require("./conversationSummaryService");
const executeTransaction = require("./executeTransactionService");
const invokeLLM = require("./llmInvokeService");
const countsToken = require("./tokenizationService");

function createNewChatPrompt(systemPrompt, message) {

    const messages = [
        {
            role: 'system',
            content: systemPrompt
        },

        {
            role: 'user',
            content: message
        }
    ]
    return messages
}

async function newChatService(message, mode, userId, onChunk, onTitle, signal) {

    const systemPrompt = buildSystemPrompt(mode);
    const correctMessage = buildUserMessage(message);
    const contentPrompt = createNewChatPrompt(systemPrompt, correctMessage);
    const titlePrompt = createNewChatPrompt(TITLE_RULES, message);

    const internalController = new AbortController();
    const cancelGeneration = () => internalController.abort();

    if (signal?.aborted) internalController.abort();
    else signal?.addEventListener('abort', cancelGeneration, {
        once: true
    });

    try {

        const [generateContent, generateTitle] = await Promise.all([
            invokeLLM(contentPrompt, null, onChunk, true, internalController.signal),
            invokeLLM(titlePrompt, null, null, false, internalController.signal).then((title) => {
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

    if (signal?.aborted) return;

    if (!isValidConversation) {
        throw new ApiError(404, "conversation not found");
    }

    const context = await createLLMContext(
        conversationId,
        userId,
        message,
        mode
    );

    if (signal?.aborted) return;

    const countInputTokens = countsToken(context.context);

    if (countInputTokens > 80000) {

        await conversationSummaryService(
            context.conversationHistory,
            conversationId,
            userId,
            signal
        );

        if (signal?.aborted) return;

        const updateContext = await createLLMContext(
            conversationId,
            userId,
            message,
            mode
        );

        if (signal?.aborted) return;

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

module.exports = { newChatService, conversationChatService }