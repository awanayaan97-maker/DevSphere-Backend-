
const mongoose = require('mongoose');

const conversationSummarySchema = new mongoose.Schema({
    conversationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Conversation',
        required: true
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    summary: {
        type: String,
        default: null
    }
}, { timestamps: true });

const ConversationSummary = mongoose.model('ConversationSummary', conversationSummarySchema);

module.exports = ConversationSummary