
const mongoose = require('mongoose');

const responseSChema = new mongoose.Schema({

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

    response: {
        type: String,
        required: true
    },

    role: {
        type: String,
        default: "assistant"
    },

    isSummarized: {
        type: Boolean,
        default: false
    }

}, { timestamps: true })

const LLMResponse = mongoose.model('LLMResponse', responseSChema)

module.exports = LLMResponse