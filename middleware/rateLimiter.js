// middleware/rateLimiter.js
const rateLimit = require('express-rate-limit')

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests — try again in 15 minutes' },
  skip: (req) => req.ip === '127.0.0.1',
})

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts — try again in 15 minutes' },
  skip: (req) => req.ip === '127.0.0.1',
})

const writeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many write requests — slow down' },
  skip: (req) => req.ip === '127.0.0.1',
})

const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many uploads — try again in 1 hour' },
  skip: (req) => req.ip === '127.0.0.1',
})

module.exports = { apiLimiter, authLimiter, writeLimiter, uploadLimiter }