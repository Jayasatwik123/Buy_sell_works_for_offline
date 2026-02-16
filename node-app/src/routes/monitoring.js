const express = require("express");
const mongoose = require("mongoose");
const { isRedisAvailable } = require("../config/redis");
const { asyncHandler } = require("../middleware/errorHandler");
const Product = require("../models/Product");
const User = require("../models/User");

const router = express.Router();

/**
 * GET /health
 * Basic health check endpoint
 */
router.get("/health", (req, res) => {
  const health = {
    status: "OK",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || "development",
  };

  res.json(health);
});

/**
 * GET /health/detailed
 * Detailed health check with dependencies
 */
router.get("/health/detailed", asyncHandler(async (req, res) => {
  const health = {
    status: "OK",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || "development",
    services: {},
    metrics: {},
  };

  // Check MongoDB connection
  try {
    const dbState = mongoose.connection.readyState;
    const stateMap = {
      0: "disconnected",
      1: "connected",
      2: "connecting",
      3: "disconnecting",
    };

    health.services.mongodb = {
      status: dbState === 1 ? "healthy" : "unhealthy",
      state: stateMap[dbState],
    };

    if (dbState === 1) {
      // Get database stats
      const db = mongoose.connection.db;
      const stats = await db.stats();
      health.services.mongodb.stats = {
        collections: stats.collections,
        dataSize: `${(stats.dataSize / 1024 / 1024).toFixed(2)} MB`,
        indexSize: `${(stats.indexSize / 1024 / 1024).toFixed(2)} MB`,
      };
    }
  } catch (error) {
    health.services.mongodb = {
      status: "unhealthy",
      error: error.message,
    };
    health.status = "DEGRADED";
  }

  // Check Redis connection
  health.services.redis = {
    status: isRedisAvailable() ? "healthy" : "unavailable",
    note: "Redis is optional - app works without it",
  };

  // Get application metrics
  try {
    const [productCount, userCount] = await Promise.all([
      Product.estimatedDocumentCount(),
      User.estimatedDocumentCount(),
    ]);

    health.metrics = {
      totalProducts: productCount,
      totalUsers: userCount,
      memoryUsage: {
        heapUsed: `${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)} MB`,
        heapTotal: `${(process.memoryUsage().heapTotal / 1024 / 1024).toFixed(2)} MB`,
        rss: `${(process.memoryUsage().rss / 1024 / 1024).toFixed(2)} MB`,
      },
    };
  } catch (error) {
    health.metrics.error = error.message;
  }

  const statusCode = health.status === "OK" ? 200 : 503;
  res.status(statusCode).json(health);
}));

/**
 * GET /health/ready
 * Readiness probe (for Kubernetes/load balancers)
 */
router.get("/health/ready", asyncHandler(async (req, res) => {
  // Check if database is connected
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      status: "NOT_READY",
      message: "Database not connected",
    });
  }

  res.json({
    status: "READY",
    message: "Service is ready to accept traffic",
  });
}));

/**
 * GET /health/live
 * Liveness probe (for Kubernetes)
 */
router.get("/health/live", (req, res) => {
  res.json({
    status: "ALIVE",
    timestamp: new Date().toISOString(),
  });
});

/**
 * GET /metrics
 * Performance metrics endpoint
 */
router.get("/metrics", asyncHandler(async (req, res) => {
  const metrics = {
    timestamp: new Date().toISOString(),
    process: {
      uptime: process.uptime(),
      pid: process.pid,
      nodeVersion: process.version,
      platform: process.platform,
    },
    memory: {
      heapUsed: process.memoryUsage().heapUsed,
      heapTotal: process.memoryUsage().heapTotal,
      rss: process.memoryUsage().rss,
      external: process.memoryUsage().external,
    },
    database: {},
  };

  // Database connection pool stats
  if (mongoose.connection.readyState === 1) {
    try {
      const poolStats = mongoose.connection.client?.topology?.s?.pool;
      if (poolStats) {
        metrics.database.connectionPool = {
          totalConnections: poolStats.totalConnectionCount || 0,
          availableConnections: poolStats.availableConnectionCount || 0,
          pendingConnections: poolStats.waitQueueSize || 0,
        };
      }

      // Collection statistics
      const [productsCount, usersCount, approvedProducts] = await Promise.all([
        Product.estimatedDocumentCount(),
        User.estimatedDocumentCount(),
        Product.countDocuments({ approvalStatus: "APPROVED", status: "Available" }),
      ]);

      metrics.database.collections = {
        products: productsCount,
        users: usersCount,
        approvedAvailableProducts: approvedProducts,
      };
    } catch (error) {
      metrics.database.error = error.message;
    }
  }

  res.json(metrics);
}));

/**
 * GET /stats
 * Public statistics (safe to expose)
 */
router.get("/stats", asyncHandler(async (req, res) => {
  const stats = await Promise.all([
    Product.countDocuments({ approvalStatus: "APPROVED", status: "Available" }),
    Product.countDocuments({ approvalStatus: "APPROVED", status: "Sold" }),
    User.estimatedDocumentCount(),
  ]);

  res.json({
    availableProducts: stats[0],
    soldProducts: stats[1],
    totalUsers: stats[2],
    lastUpdated: new Date().toISOString(),
  });
}));

module.exports = router;
