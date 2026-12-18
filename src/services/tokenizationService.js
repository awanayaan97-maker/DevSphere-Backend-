const genAI = require("../Config/geminiConfig");
const llmConfig = require("../Config/llmConfig");


async function countsToken(context = null, query = null) {

    let response;

    if (context) {

        const systemPrompt = context.systemInstruction.parts
            .map((part) => part.text)
            .join("\n");

        const contents = [
            {
                role: "user",
                parts: [{ text: systemPrompt }]
            },
            ...context.contents
        ];

        response = await genAI.models.countTokens({
            model: llmConfig.model,
            contents
        });
    }

    else if (query) {

        response = await genAI.models.countTokens({
            model: llmConfig.model,
            contents: query
        });
    }

    else {
        throw new Error("Context or query is required");
    }

    return response.totalTokens;
}

module.exports = countsToken;