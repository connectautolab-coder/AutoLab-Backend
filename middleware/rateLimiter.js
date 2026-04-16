// middleware/rateLimiter.js
// Place at: autolab-backend/middleware/rateLimiter.js

const rateLimit = require('express-rate-limit')

const baseConfig = (message) => ({
  windowMs:        15 * 60 * 1000,
  standardHeaders: true,
  legacyHeaders:   false,
  message:         { error: message },
  skip: (req) => req.ip === '127.0.0.1',
})

// General API — 100 req/15min
const apiLimiter = rateLimit({ 
  ...baseConfig('Too many requests — try again in 15 minutes'), 
  max: 100 
})

// Auth — 10 attempts/15min (brute force prevention)
const authLimiter = rateLimit({ 
  ...baseConfig('Too many login attempts — try again in 15 minutes'), 
  max: 10 
})

// Write operations — 30/15min
const writeLimiter = rateLimit({ 
  ...baseConfig('Too many write requests — slow down'), 
  max: 30 
})

// Upload — 20 uploads/hour
const uploadLimiter = rateLimit({
  ...baseConfig('Too many uploads — try again in 1 hour'),
  max:      20,
  windowMs: 60 * 60 * 1000,
})

module.exports = { apiLimiter, authLimiter, writeLimiter, uploadLimiter }