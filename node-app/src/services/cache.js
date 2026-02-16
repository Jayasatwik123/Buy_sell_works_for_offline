const User = require("../models/User");
const Product = require("../models/Product");
const { BLOCKED_USERS_CACHE_TTL_MS } = require("../config/constants");
const { getCache, setCache, deleteCache, deleteCachePattern } = require("../config/redis");

/**
 * Enhanced Cache Service
 * Multi-layer caching: Redis (L1) + In-Memory (L2)
 * Optimized for 1000+ concurrent users
 */

// ============ IN-MEMORY CACHE (L2 - Fallback) ============
let blockedUsersCache = {
  ids: [],
  lastFetched: 0,
};

// ============ CACHE KEYS ============
const CACHE_KEYS = {
  BLOCKED_USERS: "blocked_users",
  PRODUCTS_LIST: (filter) => `products:${JSON.stringify(filter)}`,
  PRODUCT_DETAIL: (id) => `product:${id}`,
  USER_PROFILE: (id) => `user:${id}`,
  PRODUCTS_COUNT: (filter) => `products_count:${JSON.stringify(filter)}`,
};

// ============ CACHE TTLs (in seconds) ============
const CACHE_TTL = {
  BLOCKED_USERS: 60, // 1 minute
  PRODUCTS_LIST: 30, // 30 seconds
  PRODUCT_DETAIL: 300, // 5 minutes
  USER_PROFILE: 180, // 3 minutes
  PRODUCTS_COUNT: 60, // 1 minute
};

/**
 * Get cached blocked user IDs (L1: Redis, L2: Memory)
 * Returns cached data if valid, otherwise fetches fresh data
 */
const getBlockedUserIds = async () => {
  // Try L1 cache (Redis)
  const redisData = await getCache(CACHE_KEYS.BLOCKED_USERS);
  if (redisData) {
    return redisData;
  }

  // Try L2 cache (Memory)
  const now = Date.now();
  if (blockedUsersCache.lastFetched > 0 && 
      (now - blockedUsersCache.lastFetched) < BLOCKED_USERS_CACHE_TTL_MS) {
    return blockedUsersCache.ids;
  }
  
  // Fetch fresh data from DB
  const blockedUsers = await User.find({ isBlocked: true }).select("_id").lean();
  const blockedIds = blockedUsers.map(u => u._id.toString());
  
  // Update both caches
  blockedUsersCache.ids = blockedIds;
  blockedUsersCache.lastFetched = now;
  await setCache(CACHE_KEYS.BLOCKED_USERS, blockedIds, CACHE_TTL.BLOCKED_USERS);
  
  return blockedIds;
};

/**
 * Invalidate the blocked users cache
 * Call this when a user is blocked/unblocked
 */
const invalidateBlockedUsersCache = async () => {
  blockedUsersCache.lastFetched = 0;
  blockedUsersCache.ids = [];
  await deleteCache(CACHE_KEYS.BLOCKED_USERS);
};

/**
 * Get cached products list
 */
const getCachedProducts = async (filter, options) => {
  const cacheKey = `${CACHE_KEYS.PRODUCTS_LIST(filter)}:${JSON.stringify(options)}`;
  return await getCache(cacheKey);
};

/**
 * Set cached products list
 */
const setCachedProducts = async (filter, options, data) => {
  const cacheKey = `${CACHE_KEYS.PRODUCTS_LIST(filter)}:${JSON.stringify(options)}`;
  await setCache(cacheKey, data, CACHE_TTL.PRODUCTS_LIST);
};

/**
 * Get cached product detail
 */
const getCachedProduct = async (productId) => {
  return await getCache(CACHE_KEYS.PRODUCT_DETAIL(productId));
};

/**
 * Set cached product detail
 */
const setCachedProduct = async (productId, data) => {
  await setCache(CACHE_KEYS.PRODUCT_DETAIL(productId), data, CACHE_TTL.PRODUCT_DETAIL);
};

/**
 * Get cached user profile
 */
const getCachedUser = async (userId) => {
  return await getCache(CACHE_KEYS.USER_PROFILE(userId));
};

/**
 * Set cached user profile
 */
const setCachedUser = async (userId, data) => {
  await setCache(CACHE_KEYS.USER_PROFILE(userId), data, CACHE_TTL.USER_PROFILE);
};

/**
 * Invalidate all product-related caches
 * Call this when products are added/updated/deleted
 */
const invalidateProductCaches = async () => {
  await deleteCachePattern("products:*");
  await deleteCachePattern("product:*");
  await deleteCachePattern("products_count:*");
};

/**
 * Invalidate specific product cache
 */
const invalidateProductCache = async (productId) => {
  await deleteCache(CACHE_KEYS.PRODUCT_DETAIL(productId));
  await invalidateProductCaches(); // Also invalidate lists
};

/**
 * Invalidate user cache
 */
const invalidateUserCache = async (userId) => {
  await deleteCache(CACHE_KEYS.USER_PROFILE(userId));
};

module.exports = {
  // Blocked users
  getBlockedUserIds,
  invalidateBlockedUsersCache,
  
  // Products
  getCachedProducts,
  setCachedProducts,
  getCachedProduct,
  setCachedProduct,
  invalidateProductCaches,
  invalidateProductCache,
  
  // Users
  getCachedUser,
  setCachedUser,
  invalidateUserCache,
};
