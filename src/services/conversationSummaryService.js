
const ConversationSummary = require('../Models/ConversationSummarySchema');
const LLMResponse = require('../Models/LLMResponse');
const UserQuery = require('../Models/UserQuerySchema');
const summaryInstrcutions = require('../Prompts/summaryPrompt');
const invokeLLM = require('./llmInvokeService');

async function conversationSummaryService(conversationHistory, conversationId, userId, signal) {
 
    const oldConversation = conversationHistory.slice(0, -5);
    const isSummaryExists = await ConversationSummary.findOne({ conversationId, user: userId });

    const queryIds = oldConversation
        .filter((item) => item.role === "user")
        .map((item) => item._id);

    const responseIds = oldConversation
        .filter((item) => item.role === "assistant")
        .map((item) => item._id);

    const context = [
        {
            role: 'system',
            content: summaryInstrcutions
        },
        ...oldConversation
    ]

    if (isSummaryExists) context.splice(1, 0, { role: 'system', content: isSummaryExists.summary })

    const summary = await invokeLLM(context, null, null, false, signal)
    await ConversationSummary.findOneAndUpdate(
        { conversationId: conversationId, user: userId },
        { $set: { summary: summary } },
        { upsert: true, new: true }
    )
    await Promise.all([

        UserQuery.updateMany(
            { _id: { $in: qureyIds } },
            { $set: { isSummarized: true } }
        ),

        LLMResponse.updateMany(
            { _id: { $in: responseIds } },
            { $set: { isSummarized: true } }
        )
    ])

    return summary
}

module.exports = conversationSummaryService