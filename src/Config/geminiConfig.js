
const { GoogleGenAI } = require("@google/genai");

const genAI = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
        timeout: 120_000,
        retryOptions: {
            attempts: 3,
            initialDelay: 1,
            maxDelay: 10,
            expBase: 2,
            jitter: 1
        }
    }
});

module.exports = genAI;
