const { incrementCounter, isRedisAvailable } = require("../config/redis");

/**
 * Rate Limiting Middleware
 * Protects API from abuse and ensures fair resource allocation
 * Supports 1000+ concurrent users
 */

// In-memory fallback rate limiting (when Redis unavailable)
const inMemoryStore = new Map();

// Cleanup in-memory store every 10 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of inMemoryStore.entries()) {
    if (now > value.resetTime) {
      inMemoryStore.delete(key);
    }
  }
}, 600000);

/**
 * Get client identifier (IP or user ID)
 */
const getClientId = (req) => {
  // Use user ID if authenticated
  if (req.userId) {
    return `user:${req.userId}`;
  }
  
  // Otherwise use IP address
  return `ip:${req.ip || req.connection.remoteAddress}`;
};

/**
 * Generic rate limiter
 * @param {Object} options - Configuration options
 * @param {number} options.windowMs - Time window in milliseconds
 * @param {number} options.max - Maximum requests per window
 * @param {string} options.message - Error message
 * @param {boolean} options.skipSuccessfulRequests - Don't count successful requests
 */
const createRateLimiter = (options = {}) => {
  const {
    windowMs = 60000, // 1 minute default
    max = 60, // 60 requests per minute default
    message = "Too many requests, please try again later",
    skipSuccessfulRequests = false,
  } = options;

  return async (req, res, next) => {
    const clientId = getClientId(req);
    const key = `ratelimit:${clientId}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const windowSeconds = Math.floor(windowMs / 1000);

    try {
      let count;
      let resetTime;

      if (isRedisAvailable()) {
        // Use Redis-based rate limiting
        count = await incrementCounter(key, windowSeconds);
        resetTime = now + windowMs;
      } else {
        // Fallback to in-memory rate limiting
        const record = inMemoryStore.get(key);
        
        if (!record || now > record.resetTime) {
          // Start new window
          count = 1;
          resetTime = now + windowMs;
          inMemoryStore.set(key, { count, resetTime });
        } else {
          // Increment existing window
          count = record.count + 1;
          resetTime = record.resetTime;
          record.count = count;
        }
      }

      // Set rate limit headers
      res.setHeader("X-RateLimit-Limit", max);
      res.setHeader("X-RateLimit-Remaining", Math.max(0, max - count));
      res.setHeader("X-RateLimit-Reset", new Date(resetTime).toISOString());

      if (count > max) {
        res.setHeader("Retry-After", Math.ceil((resetTime - now) / 1000));
        return res.status(429).json({
          message,
          retryAfter: Math.ceil((resetTime - now) / 1000),
        });
      }

      // If configured, decrement on successful response
      if (skipSuccessfulRequests) {
        res.on("finish", () => {
          if (res.statusCode < 400) {
            // Decrement counter for successful requests
            // Note: This is approximate with Redis
            if (!isRedisAvailable()) {
              const record = inMemoryStore.get(key);
              if (record) record.count = Math.max(0, record.count - 1);
            }
          }
        });
      }

      next();
    } catch (error) {
      console.error("Rate limiting error:", error);
      // On error, allow the request (fail open)
      next();
    }
  };
};

/**
 * Preset rate limiters for different endpoints
 */

// General API rate limiter (moderate)
const apiLimiter = createRateLimiter({
  windowMs: 60000, // 1 minute
  max: 100, // 100 requests per minute per user/IP
  message: "Too many API requests, please slow down",
});

// Strict rate limiter for expensive operations
const strictLimiter = createRateLimiter({
  windowMs: 60000, // 1 minute
  max: 20, // 20 requests per minute
  message: "Rate limit exceeded for this operation",
});

// Auth rate limiter (prevent brute force)
const authLimiter = createRateLimiter({
  windowMs: 900000, // 15 minutes
  max: 10, // 10 attempts per 15 minutes
  message: "Too many login attempts, please try again later",
  skipSuccessfulRequests: true, // Don't count successful logins
});

// Search rate limiter (moderate)
const searchLimiter = createRateLimiter({
  windowMs: 60000, // 1 minute
  max: 30, // 30 searches per minute
  message: "Too many search requests, please slow down",
});

// Upload rate limiter (very strict)
const uploadLimiter = createRateLimiter({
  windowMs: 3600000, // 1 hour
  max: 50, // 50 uploads per hour
  message: "Upload limit exceeded, please try again later",
});

module.exports = {
  createRateLimiter,
  apiLimiter,
  strictLimiter,
  authLimiter,
  searchLimiter,
  uploadLimiter,
};
