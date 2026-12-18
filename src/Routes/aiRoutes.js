
const router = require("express").Router();
const { articleChat, conversationChat, newChat, getConversation, deleteConversation, getConversations, testGemini } = require("../Controllers/aiController");
const authMiddleware = require("../Middlewares/auhMiddleware");
const globalAiRateLimiter = require("../Middlewares/globalRateLimiter");
const { aiLimiter } = require("../Middlewares/rateLimiter");
const validateMiddleware = require("../Middlewares/validateMiddleware");
const { inputSchema, conversationSchema } = require("../Validators/aiValidation");
const { objectIdCheck } = require("../Validators/commonValidation");

router.get("/conversations/:id", authMiddleware, validateMiddleware(objectIdCheck), getConversation);
router.get("/conversations", authMiddleware, getConversations);
router.post("/test", testGemini);

router.post("/article-chat", authMiddleware, aiLimiter, articleChat);

router.post('/new', authMiddleware, validateMiddleware(inputSchema), globalAiRateLimiter, newChat);
router.post("/community-chat/:id", authMiddleware, validateMiddleware(conversationSchema), globalAiRateLimiter, conversationChat);

router.delete("/conversations/:conversationId", authMiddleware, deleteConversation);
module.exports = router;