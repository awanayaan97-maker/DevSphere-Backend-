
const { z } = require("zod");
const mongoose = require('mongoose');

const paginationSchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(30).default(10)
});

const objectId = z.object({
    id: z.string()
        .refine(
            (id) => mongoose.Types.ObjectId.isValid(id),
            'Invalid conversation ID'
        )
});

const bodyObjectId = z.string("Id is required")
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid id")

const objectIdCheck = z.object({
    params: objectId
})

module.exports = { paginationSchema, objectId, bodyObjectId, objectIdCheck }