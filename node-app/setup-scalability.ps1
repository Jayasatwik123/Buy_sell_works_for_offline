# Scalability Setup Script
# Run this in PowerShell from the node-app directory

Write-Host "==================================" -ForegroundColor Cyan
Write-Host "  Scalability Setup Wizard" -ForegroundColor Cyan
Write-Host "  Buy/Sell Application" -ForegroundColor Cyan
Write-Host "==================================" -ForegroundColor Cyan
Write-Host ""

# Step 1: Check Node.js
Write-Host "[1/6] Checking Node.js..." -ForegroundColor Yellow
$nodeVersion = node --version 2>$null
if ($nodeVersion) {
    Write-Host "  ✓ Node.js installed: $nodeVersion" -ForegroundColor Green
} else {
    Write-Host "  ✗ Node.js not found. Please install from https://nodejs.org/" -ForegroundColor Red
    exit 1
}

# Step 2: Install Redis dependency
Write-Host ""
Write-Host "[2/6] Installing Redis dependency..." -ForegroundColor Yellow
npm install redis
if ($LASTEXITCODE -eq 0) {
    Write-Host "  ✓ Redis package installed" -ForegroundColor Green
} else {
    Write-Host "  ✗ Failed to install Redis package" -ForegroundColor Red
    exit 1
}

# Step 3: Check if Redis is available
Write-Host ""
Write-Host "[3/6] Checking for Redis server..." -ForegroundColor Yellow
$redisCheck = redis-cli ping 2>$null
if ($redisCheck -eq "PONG") {
    Write-Host "  ✓ Redis server is running" -ForegroundColor Green
    $useRedis = $true
} else {
    Write-Host "  ⚠ Redis server not found (optional)" -ForegroundColor Yellow
    Write-Host "  App will use in-memory cache" -ForegroundColor Yellow
    $useRedis = $false
}

# Step 4: Configure environment
Write-Host ""
Write-Host "[4/6] Checking environment configuration..." -ForegroundColor Yellow
if (Test-Path ".env") {
    Write-Host "  ✓ .env file exists" -ForegroundColor Green
    
    $envContent = Get-Content ".env" -Raw
    if ($envContent -match "MONGODB_URI") {
        Write-Host "  ✓ MongoDB URI configured" -ForegroundColor Green
    } else {
        Write-Host "  ⚠ MongoDB URI not found in .env" -ForegroundColor Yellow
    }
    
    if ($useRedis -and -not ($envContent -match "REDIS_URL")) {
        Write-Host "  Adding REDIS_URL to .env..." -ForegroundColor Yellow
        Add-Content ".env" "`nREDIS_URL=redis://localhost:6379"
        Write-Host "  ✓ REDIS_URL added" -ForegroundColor Green
    }
} else {
    Write-Host "  ✗ .env file not found" -ForegroundColor Red
    Write-Host "  Please create .env file with required variables" -ForegroundColor Red
    Write-Host "  See ENV_CONFIGURATION.md for details" -ForegroundColor Yellow
}

# Step 5: Test MongoDB connection
Write-Host ""
Write-Host "[5/6] Testing MongoDB connection..." -ForegroundColor Yellow
$testScript = @"
require('dotenv').config();
const mongoose = require('mongoose');
mongoose.connect(process.env.MONGODB_URI)
  .then(() => { console.log('SUCCESS'); process.exit(0); })
  .catch(() => { console.log('FAILED'); process.exit(1); });
"@
$testResult = node -e $testScript 2>$null
if ($testResult -eq "SUCCESS") {
    Write-Host "  ✓ MongoDB connection successful" -ForegroundColor Green
} else {
    Write-Host "  ⚠ MongoDB connection failed" -ForegroundColor Yellow
    Write-Host "  Check MONGODB_URI in .env" -ForegroundColor Yellow
}

# Step 6: Summary
Write-Host ""
Write-Host "[6/6] Setup Summary" -ForegroundColor Yellow
Write-Host "==================================" -ForegroundColor Cyan

Write-Host ""
Write-Host "✓ Dependencies installed" -ForegroundColor Green
if ($useRedis) {
    Write-Host "✓ Redis server available" -ForegroundColor Green
} else {
    Write-Host "⚠ Redis not available (using in-memory cache)" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Next Steps:" -ForegroundColor Cyan
Write-Host "1. Start the server:" -ForegroundColor White
Write-Host "   node server.js" -ForegroundColor Yellow
Write-Host ""
Write-Host "2. Test health endpoint:" -ForegroundColor White
Write-Host "   curl http://localhost:4000/health/detailed" -ForegroundColor Yellow
Write-Host ""
Write-Host "3. View metrics:" -ForegroundColor White
Write-Host "   curl http://localhost:4000/metrics" -ForegroundColor Yellow
Write-Host ""

if (-not $useRedis) {
    Write-Host "Optional: Install Redis for best performance" -ForegroundColor Yellow
    Write-Host "  Windows: choco install redis-64" -ForegroundColor White
    Write-Host "  Or use cloud Redis (see ENV_CONFIGURATION.md)" -ForegroundColor White
    Write-Host ""
}

Write-Host "Documentation:" -ForegroundColor Cyan
Write-Host "  - QUICK_START.md - Quick reference" -ForegroundColor White
Write-Host "  - SCALABILITY_IMPLEMENTATION.md - Full guide" -ForegroundColor White
Write-Host "  - ENV_CONFIGURATION.md - Environment setup" -ForegroundColor White
Write-Host ""

Write-Host "==================================" -ForegroundColor Cyan
Write-Host "Setup Complete! 🚀" -ForegroundColor Green
Write-Host "==================================" -ForegroundColor Cyan
