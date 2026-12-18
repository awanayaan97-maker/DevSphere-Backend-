


const { redisPubClient } = require("../Config/redis");

const WINDOW_SECONDS = 60;
const MAX_TOKENS = 240000;
const REDIS_KEY = "ratelimit:ai:tpm:global";

const fixedWindowTpmScript = `
    local current = tonumber(redis.call("GET", KEYS[1]) or "0")

    local requested = tonumber(ARGV[1])
    local limit = tonumber(ARGV[2])
    local window = tonumber(ARGV[3])

    if current + requested > limit then
        local ttl = redis.call("TTL", KEYS[1])
        return { 0, current, ttl }
    end

    local updated = redis.call("INCRBY", KEYS[1], requested)

    if updated == requested then
        redis.call("EXPIRE", KEYS[1], window)
    end

    local ttl = redis.call("TTL", KEYS[1])

    return { 1, updated, ttl }
`;

async function reserveGlobalTokens(tokens) {

    const result = await redisPubClient.eval(
        fixedWindowTpmScript,
        1,
        REDIS_KEY,
        tokens,
        MAX_TOKENS,
        WINDOW_SECONDS
    );

    const [allowed, usedTokens, remainingSeconds] = result;

    return {
        allowed: Boolean(allowed),
        usedTokens,
        availableTokens: MAX_TOKENS - usedTokens,
        remainingSeconds
    };
}

module.exports = reserveGlobalTokens;
