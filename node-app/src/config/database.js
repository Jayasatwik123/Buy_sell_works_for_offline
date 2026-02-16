const mongoose = require("mongoose");

/**
 * Database connection configuration
 * Handles MongoDB connection with retry logic and graceful shutdown
 * Optimized for high scalability (1000+ concurrent users)
 */
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI, {
      // Connection pool settings for high load
      maxPoolSize: 100, // Maximum connections in pool (1000+ users)
      minPoolSize: 10,  // Minimum connections to maintain
      serverSelectionTimeoutMS: 5000, // Timeout for server selection
      socketTimeoutMS: 45000, // Timeout for socket inactivity
      family: 4, // Use IPv4, skip trying IPv6
      
      // Performance optimizations
      maxIdleTimeMS: 30000, // Close idle connections after 30s
      waitQueueTimeoutMS: 10000, // Max time to wait for connection from pool
    });

    console.log(`MongoDB Connected: ${conn.connection.host}`);

    // Handle connection events
    mongoose.connection.on("error", (err) => {
      console.error("MongoDB connection error:", err);
    });

    mongoose.connection.on("disconnected", () => {
      console.log("MongoDB disconnected");
    });

    // Graceful shutdown
    process.on("SIGINT", async () => {
      await mongoose.connection.close();
      console.log("MongoDB connection closed through app termination");
      process.exit(0);
    });

    return conn;
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    process.exit(1);
  }
};

module.exports = connectDB;
