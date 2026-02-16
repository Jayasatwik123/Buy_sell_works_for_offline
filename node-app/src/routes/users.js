const express = require("express");
const User = require("../models/User");
const Product = require("../models/Product");
const { PRODUCTS_PER_DAY_LIMIT, RATE_LIMIT_HOURS } = require("../config/constants");
const { asyncHandler } = require("../middleware/errorHandler");
const { getCachedUser, setCachedUser, invalidateUserCache } = require("../services/cache");
const { apiLimiter } = require("../middleware/rateLimiter");

const router = express.Router();

// Apply general API rate limiting to all user routes
router.use(apiLimiter);

/**
 * GET /get-user/:userId
 * Get user profile information (with caching)
 */
router.get("/get-user/:userId", asyncHandler(async (req, res) => {
  const { userId } = req.params;

  // Try cache first
  const cached = await getCachedUser(userId);
  if (cached) {
    res.set("Cache-Control", "private, max-age=180");
    res.set("X-Cache", "HIT");
    return res.json(cached);
  }

  const user = await User.findById(userId).lean();
  
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  // Get remaining product uploads (rate limit check)
  const twentyFourHoursAgo = new Date(Date.now() - RATE_LIMIT_HOURS * 60 * 60 * 1000);
  const recentProductCount = await Product.countDocuments({
    addedBy: userId,
    createdAt: { $gte: twentyFourHoursAgo },
  });
  const remainingUploads = Math.max(0, PRODUCTS_PER_DAY_LIMIT - recentProductCount);

  const response = {
    message: "success",
    user: {
      username: user.username,
      email: user.email,
      mobile: user.mobile,
      isBlocked: user.isBlocked || false,
      blockedReason: user.blockedReason || "",
    },
    remainingUploads,
    maxUploadsPerDay: PRODUCTS_PER_DAY_LIMIT,
  };

  // Cache the result
  await setCachedUser(userId, response);

  res.set("Cache-Control", "private, max-age=180");
  res.set("X-Cache", "MISS");
  res.json(response);
}));

/**
 * PUT /update-mobile/:userId
 * Update user's mobile number (direct update)
 */
router.put("/update-mobile/:userId", asyncHandler(async (req, res) => {
  const { mobile } = req.body;

  // Validate mobile number
  if (!mobile || !/^[0-9]{10}$/.test(mobile)) {
    return res.status(400).json({
      message: "Please provide a valid 10-digit mobile number",
    });
  }

  // Direct update without OTP
  await User.updateOne({ _id: req.params.userId }, { mobile });
  
  // Invalidate user cache
  await invalidateUserCache(req.params.userId);
  
  res.json({ message: "Mobile number updated successfully" });
}));

/**
 * POST /like-product
 * Toggle like status on a product
 */
router.post("/like-product", asyncHandler(async (req, res) => {
  const { productId, userId } = req.body;

  const user = await User.findById(userId);
  
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  const isLiked = user.likedProducts.includes(productId);

  if (isLiked) {
    // Unlike: Remove from array
    await User.updateOne(
      { _id: userId },
      { $pull: { likedProducts: productId } }
    );
    res.json({ message: "unliked", isLiked: false });
  } else {
    // Like: Add to array
    await User.updateOne(
      { _id: userId },
      { $addToSet: { likedProducts: productId } }
    );
    res.json({ message: "liked", isLiked: true });
  }
}));

/**
 * POST /liked-products
 * Get all liked products for a user
 */
router.post("/liked-products", asyncHandler(async (req, res) => {
  const { userId } = req.body;

  const user = await User.findById(userId).populate("likedProducts");
  
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  res.json({
    message: "success",
    products: user.likedProducts,
  });
}));

module.exports = router;
