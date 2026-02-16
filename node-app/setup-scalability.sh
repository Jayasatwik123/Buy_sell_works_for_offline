#!/bin/bash
# Scalability Setup Script
# Run this from the node-app directory

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

echo -e "${CYAN}==================================${NC}"
echo -e "${CYAN}  Scalability Setup Wizard${NC}"
echo -e "${CYAN}  Buy/Sell Application${NC}"
echo -e "${CYAN}==================================${NC}"
echo ""

# Step 1: Check Node.js
echo -e "${YELLOW}[1/6] Checking Node.js...${NC}"
if command -v node &> /dev/null; then
    NODE_VERSION=$(node --version)
    echo -e "${GREEN}  ✓ Node.js installed: $NODE_VERSION${NC}"
else
    echo -e "${RED}  ✗ Node.js not found. Please install from https://nodejs.org/${NC}"
    exit 1
fi

# Step 2: Install Redis dependency
echo ""
echo -e "${YELLOW}[2/6] Installing Redis dependency...${NC}"
if npm install redis; then
    echo -e "${GREEN}  ✓ Redis package installed${NC}"
else
    echo -e "${RED}  ✗ Failed to install Redis package${NC}"
    exit 1
fi

# Step 3: Check if Redis is available
echo ""
echo -e "${YELLOW}[3/6] Checking for Redis server...${NC}"
if redis-cli ping &> /dev/null; then
    echo -e "${GREEN}  ✓ Redis server is running${NC}"
    USE_REDIS=true
else
    echo -e "${YELLOW}  ⚠ Redis server not found (optional)${NC}"
    echo -e "${YELLOW}  App will use in-memory cache${NC}"
    USE_REDIS=false
fi

# Step 4: Configure environment
echo ""
echo -e "${YELLOW}[4/6] Checking environment configuration...${NC}"
if [ -f ".env" ]; then
    echo -e "${GREEN}  ✓ .env file exists${NC}"
    
    if grep -q "MONGODB_URI" .env; then
        echo -e "${GREEN}  ✓ MongoDB URI configured${NC}"
    else
        echo -e "${YELLOW}  ⚠ MongoDB URI not found in .env${NC}"
    fi
    
    if [ "$USE_REDIS" = true ] && ! grep -q "REDIS_URL" .env; then
        echo -e "${YELLOW}  Adding REDIS_URL to .env...${NC}"
        echo "" >> .env
        echo "REDIS_URL=redis://localhost:6379" >> .env
        echo -e "${GREEN}  ✓ REDIS_URL added${NC}"
    fi
else
    echo -e "${RED}  ✗ .env file not found${NC}"
    echo -e "${RED}  Please create .env file with required variables${NC}"
    echo -e "${YELLOW}  See ENV_CONFIGURATION.md for details${NC}"
fi

# Step 5: Test MongoDB connection
echo ""
echo -e "${YELLOW}[5/6] Testing MongoDB connection...${NC}"
TEST_RESULT=$(node -e "require('dotenv').config(); const mongoose = require('mongoose'); mongoose.connect(process.env.MONGODB_URI).then(() => { console.log('SUCCESS'); process.exit(0); }).catch(() => { console.log('FAILED'); process.exit(1); });" 2>/dev/null)
if [ "$TEST_RESULT" = "SUCCESS" ]; then
    echo -e "${GREEN}  ✓ MongoDB connection successful${NC}"
else
    echo -e "${YELLOW}  ⚠ MongoDB connection failed${NC}"
    echo -e "${YELLOW}  Check MONGODB_URI in .env${NC}"
fi

# Step 6: Summary
echo ""
echo -e "${YELLOW}[6/6] Setup Summary${NC}"
echo -e "${CYAN}==================================${NC}"

echo ""
echo -e "${GREEN}✓ Dependencies installed${NC}"
if [ "$USE_REDIS" = true ]; then
    echo -e "${GREEN}✓ Redis server available${NC}"
else
    echo -e "${YELLOW}⚠ Redis not available (using in-memory cache)${NC}"
fi

echo ""
echo -e "${CYAN}Next Steps:${NC}"
echo -e "${NC}1. Start the server:${NC}"
echo -e "${YELLOW}   node server.js${NC}"
echo ""
echo -e "${NC}2. Test health endpoint:${NC}"
echo -e "${YELLOW}   curl http://localhost:4000/health/detailed${NC}"
echo ""
echo -e "${NC}3. View metrics:${NC}"
echo -e "${YELLOW}   curl http://localhost:4000/metrics${NC}"
echo ""

if [ "$USE_REDIS" = false ]; then
    echo -e "${YELLOW}Optional: Install Redis for best performance${NC}"
    echo -e "${NC}  Linux: sudo apt-get install redis-server${NC}"
    echo -e "${NC}  macOS: brew install redis${NC}"
    echo -e "${NC}  Or use cloud Redis (see ENV_CONFIGURATION.md)${NC}"
    echo ""
fi

echo -e "${CYAN}Documentation:${NC}"
echo -e "${NC}  - QUICK_START.md - Quick reference${NC}"
echo -e "${NC}  - SCALABILITY_IMPLEMENTATION.md - Full guide${NC}"
echo -e "${NC}  - ENV_CONFIGURATION.md - Environment setup${NC}"
echo ""

echo -e "${CYAN}==================================${NC}"
echo -e "${GREEN}Setup Complete! 🚀${NC}"
echo -e "${CYAN}==================================${NC}"
