# Environment Variables Configuration

## Required Variables

```env
# MongoDB Connection
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/sellbuy?retryWrites=true&w=majority

# Cloudinary Configuration (for image uploads)
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# JWT Secret (for authentication)
JWT_SECRET=your_super_secret_jwt_key_change_this_in_production

# Frontend URL (for CORS)
FRONTEND_URL=http://localhost:3000

# Google OAuth (for social login)
GOOGLE_CLIENT_ID=your_google_client_id.apps.googleusercontent.com
```

## Optional Variables (for Scalability)

```env
# Redis Cache (highly recommended for 1000+ users)
# If not provided, app uses in-memory cache only
REDIS_URL=redis://localhost:6379

# Or for cloud Redis with authentication
REDIS_URL=redis://username:password@your-redis-host.com:6379

# Server Configuration
PORT=4000
NODE_ENV=production

# Rate Limiting (optional - uses defaults if not set)
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX=100
```

## Redis Setup Options

### Option 1: Local Redis (Development)

**Windows:**
```bash
# Using Chocolatey
choco install redis-64

# Or download from
https://github.com/microsoftarchive/redis/releases

# Start Redis
redis-server

# Test connection
redis-cli ping
# Should return: PONG
```

**Linux/Mac:**
```bash
# Install Redis
sudo apt-get install redis-server  # Ubuntu/Debian
brew install redis                  # macOS

# Start Redis
redis-server

# Test connection
redis-cli ping
```

### Option 2: Cloud Redis (Production)

**Redis Cloud (Recommended - Free Tier Available):**
1. Sign up at https://redis.com/try-free/
2. Create a new database
3. Copy the connection string
4. Add to .env: `REDIS_URL=redis://...`

**Upstash (Serverless Redis):**
1. Sign up at https://upstash.com/
2. Create a new database
3. Copy the connection string
4. Add to .env: `REDIS_URL=redis://...`

**AWS ElastiCache, Azure Cache, or Google Cloud Memorystore:**
- Follow provider-specific setup
- Get connection string
- Add to .env

### Option 3: No Redis (Fallback)

If you don't set `REDIS_URL`, the app will:
- ✓ Still work normally
- ✓ Use in-memory caching
- ✓ Rate limiting works with in-memory store
- ✗ Cache not shared across server instances
- ✗ Cache lost on server restart

## Complete .env Example

```env
# ========== Required ==========
MONGODB_URI=mongodb+srv://myuser:mypass@cluster0.mongodb.net/sellbuy?retryWrites=true&w=majority
CLOUDINARY_CLOUD_NAME=my-cloud
CLOUDINARY_API_KEY=123456789012345
CLOUDINARY_API_SECRET=abcdefghijklmnopqrstuvwxyz123
JWT_SECRET=super-secret-key-change-in-production-make-it-long-and-random
FRONTEND_URL=http://localhost:3000
GOOGLE_CLIENT_ID=123456789-abcdefghijklmnop.apps.googleusercontent.com

# ========== Optional (Scalability) ==========
REDIS_URL=redis://localhost:6379
PORT=4000
NODE_ENV=production

# ========== Optional (Advanced) ==========
# Database Pool Configuration (defaults are optimized)
DB_MAX_POOL_SIZE=100
DB_MIN_POOL_SIZE=10

# Cache TTL (in seconds)
CACHE_TTL_PRODUCTS=30
CACHE_TTL_USERS=180
CACHE_TTL_BLOCKED_USERS=60
```

## Security Best Practices

1. **Never commit .env to git**
   ```bash
   # Add to .gitignore
   echo ".env" >> .gitignore
   ```

2. **Use strong JWT secrets**
   ```bash
   # Generate random secret
   node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
   ```

3. **Different secrets per environment**
   - Development: `.env.development`
   - Production: `.env.production`
   - Use environment-specific values

4. **Rotate secrets regularly**
   - Change JWT_SECRET periodically
   - Update API keys quarterly
   - Use secret management tools in production

## Testing Configuration

```bash
# Check if environment variables are loaded
node -e "require('dotenv').config(); console.log(process.env.MONGODB_URI ? 'MongoDB URL: Loaded ✓' : 'MongoDB URL: Missing ✗')"

# Test MongoDB connection
node -e "require('dotenv').config(); const mongoose = require('mongoose'); mongoose.connect(process.env.MONGODB_URI).then(() => console.log('MongoDB: Connected ✓')).catch(e => console.log('MongoDB: Error ✗', e.message))"

# Test Redis connection (if configured)
node -e "require('dotenv').config(); const redis = require('redis'); const client = redis.createClient({url: process.env.REDIS_URL}); client.connect().then(() => console.log('Redis: Connected ✓')).catch(e => console.log('Redis: Error/Not configured'))"
```

## Troubleshooting

**MongoDB Connection Fails:**
- Check MONGODB_URI format
- Verify IP whitelist in MongoDB Atlas
- Check network connectivity
- Ensure database user has correct permissions

**Redis Connection Fails:**
- Check if Redis is running: `redis-cli ping`
- Verify REDIS_URL format
- Check firewall settings
- App will still work, just without Redis caching

**Port Already in Use:**
- Change PORT in .env
- Or kill existing process: `lsof -ti:4000 | xargs kill` (Mac/Linux) or `netstat -ano | findstr :4000` (Windows)

**CORS Errors:**
- Update FRONTEND_URL to match your frontend URL
- Check if frontend is running on the specified port
