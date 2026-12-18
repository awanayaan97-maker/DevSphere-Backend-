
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

module.exports = { inputSchema, conversationSchema }