
const { z } = require('zod');
const mongoose = require('mongoose')

const inputSchema = z.object({

    body: z.object({
        message: z.string()
            .trim()
            .min(1, 'message is required')
            .max(20000, 'message is too long'),

        mode: z.enum(['ask', 'debug', 'explain', 'review'])
            .default('ask')
    })

});

const conversationSchema = z.object({

    body: z.object({
        message: z.string()
            .trim()
            .min(1, 'message is required')
            .max(20000, 'message is too long'),

        mode: z.enum(['ask', 'debug', 'explain', 'review'])
            .default('ask')
    }),

    params: z.object({
        id: z.string()
            .refine(
                (id) => mongoose.Types.ObjectId.isValid(id),
                'Invalid conversation ID'
            )
    })

});

module.exports = { inputSchema, conversationSchema }