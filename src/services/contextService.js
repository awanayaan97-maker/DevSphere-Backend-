const ConversationSummary = require("../Models/ConversationSummarySchema");
const LLMResponse = require("../Models/LLMResponse");
const UserQuery = require("../Models/UserQuerySchema");
const { buildSystemPrompt } = require("../Prompts/communityPrompts");

async function createLLMContext(conversationId, userId, currentMessage, mode) {

    const [userQuries, LLMResponses, conversationSummary] = await Promise.all([
        UserQuery.find({ conversationId, user: userId, isSummarized: false }).sort({ createdAt: 1 }),
        LLMResponse.find({ conversationId, user: userId, isSummarized: false }).sort({ createdAt: 1 }),
        ConversationSummary.findOne({ conversationId: conversationId, user: userId })
    ]);

    const conversationHistory = [
        ...userQuries.map((item) => ({
            _id: item._id,
            role: 'user',
            content: item.query,
            createdAt: item.createdAt
        })),

        ...LLMResponses.map((item) => ({
            _id: item._id,
            role: 'assistant',
            content: item.response,
            createdAt: item.createdAt
        }))
    ].sort((a, b) => a.createdAt - b.createdAt);

    const systemPrompt = buildSystemPrompt(mode);

    const systemInstruction = conversationSummary
        ? `${systemPrompt}\n\nConversation Summary:\n${conversationSummary.summary}`
        : systemPrompt;

    const contents = [
        ...conversationHistory.map(({ role, content }) => ({
            role: role === 'assistant' ? 'model' : 'user',
            parts: [{ text: content }]
        })),

        {
            role: 'user',
            parts: [{ text: currentMessage }]
        }
    ];

    const context = {
        systemInstruction: {
            parts: [{ text: systemInstruction }]
        },
        contents
    };

    return { context, conversationHistory };

}

module.exports = createLLMContext