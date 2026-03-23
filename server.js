// server.js
// Place at: autolab-backend/server.js

const express        = require('express')
const dotenv         = require('dotenv')
const cors           = require('cors')
const helmet         = require('helmet')
const connectDB      = require('./config/db')
const sanitize       = require('./middleware/sanitize')
const { apiLimiter, authLimiter }            = require('./middleware/rateLimiter')
const { csrfTokenRoute, csrfProtect }        = require('./middleware/csrf')
const { httpsRedirect, validateContentType } = require('./middleware/httpsRedirect')
const { morganMiddleware, logger }           = require('./middleware/logger')

dotenv.config()
connectDB()

const app = express()

// ── 1. HTTPS Redirect ──────────────────────────────────────────────────────
app.use(httpsRedirect)

// ── 2. Request Logging (Morgan) ────────────────────────────────────────────
app.use(morganMiddleware)

// ── 3. Security Headers (Helmet) ──────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc:  ["'self'"],
      styleSrc:   ["'self'", "'unsafe-inline'"],
      imgSrc:     ["'self'", 'data:', 'https://res.cloudinary.com'],
      connectSrc: ["'self'"],
      fontSrc:    ["'self'"],
      objectSrc:  ["'none'"],
      frameSrc:   ["'none'"],
    },
  },
  hsts:           { maxAge: 31536000, includeSubDomains: true, preload: true },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  xFrameOptions:  { action: 'deny' },
}))

// ── 4. CORS ────────────────────────────────────────────────────────────────
const ALLOWED_ORIGINS = [
  'https://auto-lab-wheat.vercel.app',
  'https://admin-autolab.netlify.app',
  'http://localhost:5173',
  'http://localhost:5174',
]
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) return cb(null, true)
    logger.warn(`CORS blocked: ${origin}`)
    cb(new Error('Not allowed by CORS'))
  },
  methods:        ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
  exposedHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining'],
  credentials:    true,
  maxAge:         86400,
}))

// ── 5. Body Parsing ────────────────────────────────────────────────────────
app.use(express.json({ limit: '5mb' }))
app.use(express.urlencoded({ extended: true, limit: '5mb' }))

// ── 6. Content-Type Validation ─────────────────────────────────────────────
app.use(validateContentType)

// ── 7. NoSQL Injection + XSS Sanitization ─────────────────────────────────
app.use(sanitize)

// ── 8. Rate Limiting ───────────────────────────────────────────────────────
app.use('/api/',      apiLimiter)
app.use('/api/auth/', authLimiter)

// ── 9. CSRF Token endpoint ─────────────────────────────────────────────────
app.get('/api/csrf-token', csrfTokenRoute)

// ── 10. CSRF Protection ────────────────────────────────────────────────────
app.use(csrfProtect)

// ── 11. Routes ─────────────────────────────────────────────────────────────
app.use('/api/cars',   require('./routes/cars'))
app.use('/api/posts',  require('./routes/posts'))
app.use('/api/upload', require('./routes/upload'))
app.use('/api/auth',   require('./routes/auth'))

// ── Health check ───────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({ status: 'ok', message: '🚀 AutoLab Backend Running!', env: process.env.NODE_ENV || 'development' })
})

// ── 404 ────────────────────────────────────────────────────────────────────
app.use((req, res) => res.status(404).json({ error: 'Route not found' }))

// ── Global Error Handler ───────────────────────────────────────────────────
app.use((err, req, res, next) => {
  const isProd = process.env.NODE_ENV === 'production'
  logger.error(err.message, { stack: err.stack, path: req.path })
  res.status(err.status || 500).json({ error: isProd ? 'An error occurred' : err.message })
})

// ── Keep alive ─────────────────────────────────────────────────────────────
const https = require('https')
setInterval(() => https.get('https://auto-lab-backend.onrender.com').on('error', () => {}), 840000)

const PORT = process.env.PORT || 5000
app.listen(PORT, () => logger.info(`✅ Server running on port ${PORT}`))