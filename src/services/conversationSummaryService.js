
const ConversationSummary = require('../Models/ConversationSummarySchema');
const LLMResponse = require('../Models/LLMResponse');
const UserQuery = require('../Models/UserQuerySchema');
const summaryInstrcutions = require('../Prompts/summaryPrompt');
const executeTransaction = require('./executeTransactionService');
const reserveGlobalTokens = require('./globalTpmBucketService');
const invokeLLM = require('./llmInvokeService');
const countsToken = require('./tokenizationService');

async function conversationSummaryService(
    conversationHistory,
    conversationId,
    userId,
    signal
) {

    const oldConversation = conversationHistory.slice(0, -5);

    const isSummaryExists = await ConversationSummary.findOne({
        conversationId,
        user: userId
    });

    const queryIds = oldConversation
        .filter((item) => item.role === "user")
        .map((item) => item._id);

    const responseIds = oldConversation
        .filter((item) => item.role === "assistant")
        .map((item) => item._id);

    const systemInstruction = isSummaryExists
        ? `${summaryInstrcutions}\n\nPrevious Conversation Summary:\n${isSummaryExists.summary}`
        : summaryInstrcutions;

    const contents = oldConversation.map((item) => ({
        role: item.role === "assistant" ? "model" : "user",
        parts: [{ text: item.content }]
    }));

    const context = {
        systemInstruction: {
            parts: [{ text: systemInstruction }]
        },
        contents
    };


    const summaryTokens = await countsToken(context);
    if (signal?.aborted) return;

    const result = await reserveGlobalTokens(summaryTokens);
    if (!result.allowed) throw new ApiError(429, `AI service is busy. Please try again in ${result.remainingSeconds} seconds.`);

    const summary = await invokeLLM(context, null, null, false, signal);

    await executeTransaction(async (session) => {

        await ConversationSummary.findOneAndUpdate(
            { conversationId, user: userId },
            { $set: { summary } },
            {
                upsert: true,
                new: true,
                session
            }
        );

        await UserQuery.updateMany(
            {
                _id: { $in: queryIds },
                conversationId,
                user: userId
            },
            { $set: { isSummarized: true } },
            { session }
        );

        await LLMResponse.updateMany(
            {
                _id: { $in: responseIds },
                conversationId,
                user: userId
            },
            { $set: { isSummarized: true } },
            { session }
        );

    });

    return summary;
}

module.exports = conversationSummaryService