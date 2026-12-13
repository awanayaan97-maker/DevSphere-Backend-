
const mongoose = require('mongoose');

const conversationSchema = new mongoose.Schema({

    title: {
        type: String,
        require: true
    },

    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }


}, { timestamps: true })

const Conversation = mongoose.model('Conversation', conversationSchema);

module.exports = Conversation