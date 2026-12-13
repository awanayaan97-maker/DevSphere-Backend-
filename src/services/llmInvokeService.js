
const { groq, llmConfig } = require('../Config/llmConfig');
const ApiError = require('../utils/ApiError');

async function invokeLLM(messages, responseFormat = null, onChunk = null, stream, signal = null) {

    try {

        let response = ''

        const completion = await groq.chat.completions.create(
            {
                model: llmConfig.model,
                messages,
                temperature: llmConfig.temperature,
                ...(responseFormat && { response_format: responseFormat }),
                max_completion_tokens: llmConfig.max_completion_tokens,
                stream: stream
            },

            { signal }
        )


        if (stream) {

            for await (const chunk of completion) {
                const content = chunk.choices[0]?.delta?.content || ''
                if (content && !signal?.aborted) {
                    await onChunk(content)
                    response += content
                }
            }
            return response
        }

        return completion.choices[0]?.message?.content || ''

    }

    catch (error) {
        throw new ApiError(error?.status || 500, error?.message || "Internel Server Error")
    }

}

module.exports = invokeLLM