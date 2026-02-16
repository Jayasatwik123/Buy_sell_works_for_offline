const redis = require("redis");

/**
 * Redis Configuration
 * Provides caching layer for high-traffic queries
 * Supports 1000+ concurrent users by reducing database load
 */

let redisClient = null;
let isRedisEnabled = false;

/**
 * Initialize Redis connection
 */
const connectRedis = async () => {
  // Redis is optional - app works without it
  if (!process.env.REDIS_URL) {
    console.log("Redis not configured - caching disabled");
    isRedisEnabled = false;
    return null;
  }

  try {
    redisClient = redis.createClient({
      url: process.env.REDIS_URL,
      socket: {
        connectTimeout: 5000,
        reconnectStrategy: (retries) => {
          if (retries > 10) {
            console.log("Redis: Max reconnection attempts reached");
            return new Error("Redis reconnection failed");
          }
          // Exponential backoff: 50ms, 100ms, 200ms, etc.
          return Math.min(retries * 50, 3000);
        },
      },
    });

    redisClient.on("error", (err) => {
      console.error("Redis Client Error:", err);
      isRedisEnabled = false;
    });

    redisClient.on("connect", () => {
      console.log("Redis Client Connecting...");
    });

    redisClient.on("ready", () => {
      console.log("Redis Client Ready");
      isRedisEnabled = true;
    });

    redisClient.on("reconnecting", () => {
      console.log("Redis Client Reconnecting...");
    });

    await redisClient.connect();
    return redisClient;
  } catch (error) {
    console.error("Redis connection failed:", error.message);
    isRedisEnabled = false;
    return null;
  }
};

/**
 * Get cached data
 * @param {string} key - Cache key
 * @returns {Promise<any|null>} Parsed cached data or null
 */
const getCache = async (key) => {
  if (!isRedisEnabled || !redisClient) return null;

  try {
    const data = await redisClient.get(key);
    return data ? JSON.parse(data) : null;
  } catch (error) {
    console.error("Redis GET error:", error.message);
    return null;
  }
};

/**
 * Set cache data
 * @param {string} key - Cache key
 * @param {any} value - Data to cache
 * @param {number} ttl - Time to live in seconds (default: 60)
 */
const setCache = async (key, value, ttl = 60) => {
  if (!isRedisEnabled || !redisClient) return false;

  try {
    await redisClient.setEx(key, ttl, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error("Redis SET error:", error.message);
    return false;
  }
};

/**
 * Delete cache entry
 * @param {string} key - Cache key or pattern
 */
const deleteCache = async (key) => {
  if (!isRedisEnabled || !redisClient) return false;

  try {
    await redisClient.del(key);
    return true;
  } catch (error) {
    console.error("Redis DEL error:", error.message);
    return false;
  }
};

/**
 * Delete cache entries by pattern
 * @param {string} pattern - Pattern to match (e.g., "products:*")
 */
const deleteCachePattern = async (pattern) => {
  if (!isRedisEnabled || !redisClient) return false;

  try {
    const keys = await redisClient.keys(pattern);
    if (keys.length > 0) {
      await redisClient.del(keys);
    }
    return true;
  } catch (error) {
    console.error("Redis pattern DEL error:", error.message);
    return false;
  }
};

/**
 * Increment a counter (for rate limiting)
 * @param {string} key - Counter key
 * @param {number} ttl - Expiry time in seconds
 * @returns {Promise<number>} Current count
 */
const incrementCounter = async (key, ttl = 3600) => {
  if (!isRedisEnabled || !redisClient) return 0;

  try {
    const count = await redisClient.incr(key);
    if (count === 1) {
      // First increment, set expiry
      await redisClient.expire(key, ttl);
    }
    return count;
  } catch (error) {
    console.error("Redis INCR error:", error.message);
    return 0;
  }
};

/**
 * Check if Redis is available
 */
const isRedisAvailable = () => isRedisEnabled;

/**
 * Graceful shutdown
 */
const disconnectRedis = async () => {
  if (redisClient) {
    await redisClient.quit();
    console.log("Redis connection closed");
  }
};

module.exports = {
  connectRedis,
  getCache,
  setCache,
  deleteCache,
  deleteCachePattern,
  incrementCounter,
  isRedisAvailable,
  disconnectRedis,
};
