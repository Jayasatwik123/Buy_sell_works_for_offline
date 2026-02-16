/**
 * Server Entry Point (Scalable Version)
 * Optimized for 1000+ concurrent users
 * 
 * To use this version:
 * 1. Update package.json "main" field to point to this file
 * 2. Or start with: node server.js
 */

require("dotenv").config();
const connectDB = require("./src/config/database");
const { connectRedis, disconnectRedis } = require("./src/config/redis");
const createApp = require("./src/app");

const PORT = process.env.PORT || 4000;

// Initialize and start the server
const startServer = async () => {
  try {
    // Connect to MongoDB with optimized connection pool
    console.log("Connecting to MongoDB...");
    await connectDB();

    // Connect to Redis (optional - app works without it)
    console.log("Connecting to Redis...");
    await connectRedis();

    // Create Express app with all middleware and routes
    const app = createApp();

    // Start the server
    const server = app.listen(PORT, () => {
      console.log(`✓ Server running on port ${PORT}`);
      console.log(`✓ Environment: ${process.env.NODE_ENV || "development"}`);
      console.log(`✓ Scalable for 1000+ concurrent users`);
      console.log(`\nEndpoints:`);
      console.log(`  - Health: http://localhost:${PORT}/health`);
      console.log(`  - Detailed Health: http://localhost:${PORT}/health/detailed`);
      console.log(`  - Metrics: http://localhost:${PORT}/metrics`);
    });

    // Graceful shutdown
    const gracefulShutdown = async (signal) => {
      console.log(`\n${signal} received. Starting graceful shutdown...`);
      
      server.close(async () => {
        console.log("✓ HTTP server closed");
        
        // Disconnect Redis
        await disconnectRedis();
        console.log("✓ Redis disconnected");
        
        // MongoDB disconnection is handled in database.js
        process.exit(0);
      });

      // Force shutdown after 10 seconds
      setTimeout(() => {
        console.error("⚠ Forced shutdown after timeout");
        process.exit(1);
      }, 10000);
    };

    // Handle shutdown signals
    process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
    process.on("SIGINT", () => gracefulShutdown("SIGINT"));

    // Handle uncaught errors
    process.on("uncaughtException", (error) => {
      console.error("Uncaught Exception:", error);
      gracefulShutdown("uncaughtException");
    });

    process.on("unhandledRejection", (reason, promise) => {
      console.error("Unhandled Rejection at:", promise, "reason:", reason);
      gracefulShutdown("unhandledRejection");
    });

  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

// Start the server
startServer();
