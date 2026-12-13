
const router = require("express").Router();
const { articleChat, conversationChat, newChat } = require("../Controllers/aiController");
const authMiddleware = require("../Middlewares/auhMiddleware");
const { aiLimiter } = require("../Middlewares/rateLimiter");
const validateMiddleware = require("../Middlewares/validateMiddleware");
const { inputSchema, conversationSchema } = require("../Validators/aiValidation");

router.post("/article-chat", authMiddleware, aiLimiter, articleChat);
router.post('/new', authMiddleware, validateMiddleware(inputSchema), newChat);
router.post("/community-chat/:id", authMiddleware, validateMiddleware(conversationSchema), aiLimiter, conversationChat);

module.exports = router;