
// const mongoose = require("mongoose");
// const PublishArticle = require("../Models/PublishArticleSchema");
// const ApiError = require("../utils/ApiError");
// const htmlToText = require("../utils/htmlToText");
// const { generateAnswer } = require("../services/aiService");
// const { buildSystemPrompt, getQuickPrompt } = require("../Prompts/articlePrompts");
// const communityPrompts = require("../Prompts/communityPrompts");

const genAI = require("../Config/geminiConfig");
const { newChatService, conversationChatService, getConversationService, deleteConversationService, getConversationsService, articleAiService } = require("../services/aiService");
const countsToken = require("../services/tokenizationService");
const ApiResponse = require("../utils/ApiResponse");

// const MAX_MESSAGE_LENGTH = 300;
// const MAX_HISTORY = 6;
// const MAX_HISTORY_CONTENT = 4000;
// const COMMUNITY_MAX_HISTORY = 4;

// function cleanHistory(history) {

//     if (!Array.isArray(history)) return [];

//     return history
//         .filter((m) => (m?.role === "user" || m?.role === "assistant") && typeof m?.content === "string")
//         .map((m) => ({ role: m.role, content: m.content.trim().slice(0, MAX_HISTORY_CONTENT) }))
//         .filter((m) => m.content.length > 0)
//         .slice(-MAX_HISTORY);
// }

// function cleanCommunityHistory(history) {

//     if (!Array.isArray(history)) return [];

//     return history
//         .filter((m) => (m?.role === "user" || m?.role === "assistant") && typeof m?.content === "string")
//         .map((m) => ({ role: m.role, content: m.content.trim().slice(0, communityPrompts.MAX_MESSAGE_LENGTH) }))
//         .filter((m) => m.content.length > 0)
//         .map((m) => m.role === "user"
//             ? { role: "user", content: communityPrompts.buildUserMessage(m.content) }
//             : m
//         )
//         .slice(-COMMUNITY_MAX_HISTORY);
// }

// async function articleChat(req, res, next) {

//     try {

//         const { articleId, quick, message, history } = req.body ?? {};
//         if (!req.user?.id) throw new ApiError(401, "Please login to use the AI assistant.");

//         if (!mongoose.isValidObjectId(articleId)) {
//             throw new ApiError(400, "Invalid article id.");
//         }

//         const hasQuick = quick !== undefined && quick !== null && quick !== "";
//         const hasMessage = typeof message === "string" && message.trim() !== "";

//         if (hasQuick === hasMessage) {
//             throw new ApiError(400, "Send either 'quick' or 'message', not both.");
//         }

//         if (hasMessage && message.trim().length > MAX_MESSAGE_LENGTH) {
//             throw new ApiError(400, `Message must be ${MAX_MESSAGE_LENGTH} characters or less.`);
//         }

//         const article = await PublishArticle
//             .findById(articleId)
//             .select("title content")
//             .lean();

//         if (!article) throw new ApiError(404, "Article not found.");

//         const text = htmlToText(article.content);
//         if (!text) throw new ApiError(400, "This article has no readable content.");

//         const system = buildSystemPrompt({ title: article.title, text });
//         let userMessage;

//         if (hasQuick) {
//             userMessage = getQuickPrompt(quick);
//             if (!userMessage) throw new ApiError(400, "Invalid quick option.");
//         } else {
//             userMessage = message.trim();
//         }

//         const cleanedHistory = cleanHistory(history);
//         const answer = await generateAnswer({
//             system,
//             messages: [
//                 ...cleanedHistory,
//                 { role: "user", content: userMessage }
//             ]
//         });

//         res.status(200).json(new ApiResponse(200, "AI answer", { answer }));

//     } catch (error) {
//         next(error);
//     }
// }

// async function communityChat(req, res, next) {

//     try {

//         const { mode: requestedMode, message, history } = req.body ?? {};
//         const mode = communityPrompts.resolveMode(requestedMode);

//         if (!mode) {
//             throw new ApiError(400, "Invalid mode. Use ask, explain, debug or review.");
//         }

//         if (typeof message !== "string" || message.trim() === "") {
//             throw new ApiError(400, "Message is required.");
//         }

//         if (message.trim().length > communityPrompts.MAX_MESSAGE_LENGTH) {
//             throw new ApiError(400, `Message must be ${communityPrompts.MAX_MESSAGE_LENGTH} characters or less.`);
//         }

//         const system = communityPrompts.buildSystemPrompt(mode);
//         const userMessage = communityPrompts.buildUserMessage(message.trim());
//         const cleanedHistory = cleanCommunityHistory(history);
//         const answer = await generateAnswer({
//             system,
//             messages: [
//                 ...cleanedHistory,
//                 { role: "user", content: userMessage }
//             ],
//             maxTokens: 2000
//         });

//         const relatedPosts = [];
//         res.status(200).json(new ApiResponse(200, "AI answer", { answer, relatedPosts }));

//     } catch (error) {
//         next(error);
//     }
// }


// async function articleChat(req, res, next) {
//     console.log('Every thing is fine');
// }


async function articleAiController(req, res, next) {

    const { query, history, option } = req.validated.body;
    const { id } = req.validated.params;

    const abortController = new AbortController();

    res.on('close', () => {
        if (!res.writableEnded) abortController.abort();
    });

    try {

        res.setHeader('Content-Type', 'text/plain; charset=utf-8');

        await articleAiService(
            id,
            query,
            history,
            option,
            (chunk) => res.write(chunk),
            abortController.signal
        );

        res.end();
    }

    catch (error) {

        if (abortController.signal.aborted) return;

        if (!res.headersSent) return next(error);

        res.end();
    }
}

async function newChat(req, res, next) {

    const { message, mode } = req.validated.body;
    const userId = req.user.id;

    const abortController = new AbortController();
    res.on('close', () => {
        if (!res.writableEnded) abortController.abort();
    });

    const sendEvent = (data) => {
        if (!res.writableEnded && !abortController.signal.aborted) {
            res.write(`data: ${JSON.stringify(data)}\n\n`);
        }
    };

    try {

        const messageTokens = await countsToken(null, message);
        if (messageTokens > 10000) throw new ApiError(400, "Message token limit exceeded");

        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');

        res.flushHeaders();

        const result = await newChatService(
            message,
            mode,
            userId,
            (chunk) => {
                sendEvent({
                    type: 'content',
                    content: chunk
                });
            },
            (title) => {
                sendEvent({
                    type: 'title',
                    content: title
                });
            },
            abortController.signal
        );

        if (abortController.signal.aborted) return;

        sendEvent({
            type: 'conversation',
            conversationId: result
        });

        sendEvent({
            type: 'done'
        });

        res.end();
    }

    catch (error) {

        console.error("New Chat Error:", error);

        if (abortController.signal.aborted) return;

        if (res.headersSent) {
            sendEvent({
                type: 'error',
                message: error.message || 'Something went wrong.'
            });

            return res.end();
        }

        next(error);
    }
}

async function conversationChat(req, res, next) {

    const { message, mode } = req.validated.body
    const { id } = req.validated.params
    const userId = req.user.id

    const abortController = new AbortController();
    res.on('close', () => {
        if (!res.writableEnded) abortController.abort()
    })

    try {

        const messageTokens = await countsToken(null, message)
        if (messageTokens > 10000) throw new ApiError(400, "Message token limit exceeded");

        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        await conversationChatService(
            id,
            userId,
            message,
            mode,
            (chunk) => res.write(chunk),
            abortController.signal
        )
        res.end()
    }

    catch (error) {

        if (abortController.signal.aborted) return
        if (!res.headersSent) return next(error)
        res.end()
    }

}

async function getConversation(req, res, next) {

    try {
        const { id } = req.validated.params;
        const userId = req.user.id;

        const conversation = await getConversationService(
            id,
            userId
        );

        return res.status(200).json(
            new ApiResponse(
                200,
                "Conversation fetched successfully",
                conversation
            )
        );

    } catch (error) {
        next(error);
    }
};

async function getConversations(req, res, next) {

    try {
        const userId = req.user.id;
        const conversations = await getConversationsService(userId);

        return res.status(200).json(
            new ApiResponse(
                200,
                "Conversations fetched successfully",
                conversations
            )
        );

    } catch (error) {
        next(error);
    }
};

async function deleteConversation(req, res, next) {

    try {
        const { conversationId } = req.params;
        const userId = req.user.id;

        await deleteConversationService(conversationId, userId);

        return res.status(200).json(
            new ApiResponse(
                200,
                "Conversation deleted successfully",
                null
            )
        );

    } catch (error) {
        next(error);
    }
};

module.exports = { articleAiController, newChat, conversationChat, getConversation, getConversations, deleteConversation };