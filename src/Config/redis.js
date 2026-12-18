

const Redis = require("ioredis");
const dotenv = require("dotenv").config();

if (!process.env.REDIS_URL) {
    throw new Error("REDIS_URL is missing in environment variables");
}

const redisPubClient = new Redis(process.env.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: null
});

const redisSubClient = redisPubClient.duplicate();

redisPubClient.on("error", (error) => {
    console.error("Redis Publisher Error:", error);
});

redisSubClient.on("error", (error) => {
    console.error("Redis Subscriber Error:", error);
});

const redisReady = (async () => {
    await Promise.all([
        redisPubClient.connect(),
        redisSubClient.connect()
    ]);

    console.log("Redis Connected Successfully");
})();

module.exports = {
    redisPubClient,
    redisSubClient,
    redisReady
};
