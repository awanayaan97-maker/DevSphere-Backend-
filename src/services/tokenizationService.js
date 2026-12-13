
const { encode } = require("gpt-tokenizer");

function countsToken(prompt) {

    const totalTokens = prompt.reduce((total, message) => {
        const roleToken = encode(message.role).length
        const contentToken = encode(message.content).length
        return total + roleToken + contentToken
    }, 0)

    return totalTokens

}

module.exports = countsToken