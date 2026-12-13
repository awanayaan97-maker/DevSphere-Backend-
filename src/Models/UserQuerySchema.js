
const mongoose = require('mongoose');


const querySchema = new mongoose.Schema({

    conversationId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: 'Conversation'
    },

    user: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: 'User'
    },

    query: {
        type: String,
        required: true,
        maxLength: 20000
    },

    role: {
        type: String,
        default: "user"
    },

    isSummarized: {
        type: Boolean,
        default: false
    }

}, { timestamps: true })

const UserQuery = mongoose.model('UserQuery', querySchema);

module.exports = UserQuery