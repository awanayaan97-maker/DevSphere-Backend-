
const ApiError = require('../utils/ApiError');
const llmConfig = require('../Config/llmConfig');
const genAI = require('../Config/geminiConfig');

async function invokeLLM(
    context,
    responseFormat = null,
    onChunk = null,
    stream = false,
    signal = null
) {
    try {

        let response = '';

        const config = {
            temperature: llmConfig.temperature,
            maxOutputTokens: llmConfig.maxOutputTokens,
            systemInstruction: context.systemInstruction,
            ...(signal && { abortSignal: signal })
        };

        if (stream) {
            const completion = await genAI.models.generateContentStream({
                model: llmConfig.model,
                contents: context.contents,
                config
            });

            for await (const chunk of completion) {
                const content = chunk.text || '';

                if (content && !signal?.aborted) {
                    await onChunk(content);
                    response += content;
                }
            }

            return response;
        }

        const completion = await genAI.models.generateContent({
            model: llmConfig.model,
            contents: context.contents,
            config
        });

        return completion.text || '';

    } catch (error) {
        if (signal?.aborted) {
            throw error;
        }

        throw new ApiError(
            error?.status || 500,
            error?.message || "Internal Server Error"
        );
    }
}

module.exports = invokeLLM