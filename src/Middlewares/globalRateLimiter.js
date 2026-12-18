

const ApiError = require("../utils/ApiError");
const { redisPubClient } = require("../Config/redis");

const WINDOW_SECONDS = 60;
const MAX_REQUESTS = 6;

const fixedWindowScript = `
    local current = redis.call("INCR", KEYS[1])

    if current == 1 then
        redis.call("EXPIRE", KEYS[1], ARGV[1])
    end

    local ttl = redis.call("TTL", KEYS[1])

    return { current, ttl }
`;

async function globalAiRateLimiter(req, res, next) {
    
    try {
        const result = await redisPubClient.eval(
            fixedWindowScript,
            1,
            "ratelimit:ai:global",
            WINDOW_SECONDS
        );

        const [currentRequests, remainingSeconds] = result;

        if (currentRequests > MAX_REQUESTS) {
            return next(
                new ApiError(
                    429,
                    `AI service is busy. Please try again in ${remainingSeconds} seconds.`
                )
            );
        }

        next();

    } catch (error) {
        console.error("Global AI Rate Limiter Error:", error);

        return next(
            new ApiError(
                503,
                "AI service is temporarily unavailable. Please try again later."
            )
        );
    }
}

module.exports = globalAiRateLimiter;
