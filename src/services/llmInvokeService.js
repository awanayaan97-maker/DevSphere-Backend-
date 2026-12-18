
// const { groq, llmConfig } = require('../Config/groqConfig');
const ApiError = require('../utils/ApiError');
const llmConfig = require('../Config/llmConfig');
const genAI = require('../Config/geminiConfig');

// async function invokeLLM(messages, responseFormat = null, onChunk = null, stream, signal = null) {

//     try {

//         let response = ''

//         const completion = await groq.chat.completions.create(
//             {
//                 model: llmConfig.model,
//                 messages,
//                 temperature: llmConfig.temperature,
//                 ...(responseFormat && { response_format: responseFormat }),
//                 max_completion_tokens: llmConfig.max_completion_tokens,
//                 stream: stream
//             },

//             { signal }
//         )


//         if (stream) {

//             for await (const chunk of completion) {
//                 const content = chunk.choices[0]?.delta?.content || ''
//                 if (content && !signal?.aborted) {
//                     await onChunk(content)
//                     response += content
//                 }
//             }
//             return response
//         }

//         return completion.choices[0]?.message?.content || ''

//     }

//     catch (error) {
//         throw new ApiError(error?.status || 500, error?.message || "Internel Server Error")
//     }

// }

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