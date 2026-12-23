
const { z } = require('zod');
const { objectId } = require('./commonValidation');

const inputSchema = z.object({

    body: z.object({
        message: z.string()
            .trim()
            .min(1, 'message is required')
            .max(6000, 'message is too long'),

        mode: z.enum(['ask', 'debug', 'explain', 'review'])
            .default('ask')
    })

});

const conversationSchema = z.object({

    body: z.object({
        message: z.string()
            .trim()
            .min(1, 'message is required')
            .max(6000, 'message is too long'),

        mode: z.enum(['ask', 'debug', 'explain', 'review'])
            .default('ask')
    }),

    params: objectId

});

const articleAiSchema = z.object({

    body: z.object({

        query: z.string()
            .trim()
            .max(300, "query is too long")
            .default(""),

        history: z.array(
            z.object({
                role: z.enum(["user", "model"]),
                content: z.string()
                    .trim()
                    .min(1, "message cannot be empty")
                    .max(6000, "message is too long")
            })
        )
            .max(5, "history cannot contain more than 5 messages")
            .default([]),

        option: z.string()
            .trim()
            .default("")
            .transform((value) => {
                const allowedOptions = [
                    "summary",
                    "keyPoints",
                    "simple",
                    "example",
                    "prerequisites",
                    "quiz"
                ];

                return allowedOptions.includes(value) ? value : "";
            })

    }).refine(
        (data) => data.query.length > 0 || data.option.length > 0,
        {
            message: "query or option is required",
            path: ["query"]
        }
    ),

    params: objectId

});

module.exports = { inputSchema, conversationSchema, articleAiSchema }