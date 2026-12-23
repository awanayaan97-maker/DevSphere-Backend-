
const { newChatService, conversationChatService, getConversationService, deleteConversationService, getConversationsService, articleAiService } = require("../services/aiService");
const countsToken = require("../services/tokenizationService");
const ApiResponse = require("../utils/ApiResponse");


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