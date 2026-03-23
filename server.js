// server.js
// Place at: autolab-backend/server.js

const express        = require('express')
const dotenv         = require('dotenv')
const cors           = require('cors')
const helmet         = require('helmet')
const connectDB      = require('./config/db')
const sanitize       = require('./middleware/sanitize')
const { apiLimiter, authLimiter }       = require('./middleware/rateLimiter')
const { csrfTokenRoute, csrfProtect }   = require('./middleware/csrf')
const { httpsRedirect, validateContentType } = require('./middleware/httpsRedirect')

dotenv.config()
connectDB()

const app = express()

// ── 1. HTTPS Redirect (production only) ───────────────────────────────────
app.use(httpsRedirect)

// ── 2. Security Headers — Helmet ──────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc:  ["'self'"],
      scriptSrc:   ["'self'"],
      styleSrc:    ["'self'", "'unsafe-inline'"],
      imgSrc:      ["'self'", 'data:', 'https://res.cloudinary.com'],
      connectSrc:  ["'self'"],
      fontSrc:     ["'self'"],
      objectSrc:   ["'none'"],
      frameSrc:    ["'none'"],
    },
  },
  hsts: {
    maxAge:            31536000,  // 1 year
    includeSubDomains: true,
    preload:           true,
  },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  xFrameOptions:  { action: 'deny' },
}))

// ── 3. CORS ────────────────────────────────────────────────────────────────
const ALLOWED_ORIGINS = [
  'https://auto-lab-wheat.vercel.app',   // production frontend
  'https://admin-autolab.netlify.app',   // admin panel
  'http://localhost:5173',               // local frontend
  'http://localhost:5174',               // local admin
]
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, Postman, curl)
    if (!origin || ALLOWED_ORIGINS.includes(origin)) return callback(null, true)
    callback(new Error('Not allowed by CORS'))
  },
  methods:          ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders:   ['Content-Type', 'Authorization', 'X-CSRF-Token'],
  exposedHeaders:   ['X-RateLimit-Limit', 'X-RateLimit-Remaining'],
  credentials:      true,
  maxAge:           86400,
}))

// ── 4. Body Parsing (with size limits) ────────────────────────────────────
app.use(express.json({ limit: '5mb' }))
app.use(express.urlencoded({ extended: true, limit: '5mb' }))

// ── 5. Content-Type Validation ─────────────────────────────────────────────
app.use(validateContentType)

// ── 6. NoSQL Injection + XSS Sanitization ─────────────────────────────────
app.use(sanitize)

// ── 7. Rate Limiting ───────────────────────────────────────────────────────
app.use('/api/',      apiLimiter)
app.use('/api/auth/', authLimiter)

// ── 8. CSRF Token endpoint (frontend calls this on load) ───────────────────
app.get('/api/csrf-token', csrfTokenRoute)

// ── 9. CSRF Protection on all state-changing routes ───────────────────────
app.use(csrfProtect)

// ── 10. Routes ─────────────────────────────────────────────────────────────
app.use('/api/cars',   require('./routes/cars'))
app.use('/api/posts',  require('./routes/posts'))
app.use('/api/upload', require('./routes/upload'))
app.use('/api/auth',   require('./routes/auth'))

// ── Health check ───────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    message: '🚀 AutoLab Backend Running!',
    env:     process.env.NODE_ENV || 'development',
  })
})

// ── 404 handler ────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' })
})

// ── Global error handler ───────────────────────────────────────────────────
app.use((err, req, res, next) => {
  // Don't leak error details in production
  const isProd = process.env.NODE_ENV === 'production'
  console.error('❌', err.message)
  res.status(err.status || 500).json({
    error: isProd ? 'An error occurred' : err.message
  })
})

// ── Keep alive (prevents Render free tier from sleeping) ───────────────────
const https = require('https')
setInterval(() => {
  https.get('https://auto-lab-backend.onrender.com').on('error', () => {})
}, 840000)

const PORT = process.env.PORT || 5000
app.listen(PORT, () => console.log(`✅ Server running on port ${PORT}`))