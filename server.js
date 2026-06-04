// server.js
const express        = require('express')
const dotenv         = require('dotenv')
const cors           = require('cors')
const helmet         = require('helmet')
const connectDB      = require('./config/db')
const sanitize       = require('./middleware/sanitize')
const { apiLimiter, authLimiter }            = require('./middleware/rateLimiter')
const { httpsRedirect, validateContentType } = require('./middleware/httpsRedirect')
const { morganMiddleware, logger }           = require('./middleware/logger')

dotenv.config()
connectDB()

const app = express()
app.set('trust proxy', 1)
app.use(httpsRedirect)
app.use(morganMiddleware)

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc:  ["'self'"],
      styleSrc:   ["'self'", "'unsafe-inline'"],
      imgSrc:     ["'self'", 'data:', 'https://res.cloudinary.com'],
      connectSrc: ["'self'", 'https://api.openai.com', 'https://generativelanguage.googleapis.com'],
      fontSrc:    ["'self'"],
      objectSrc:  ["'none'"],
      frameSrc:   ["'none'"],
    },
  },
  hsts:           { maxAge: 31536000, includeSubDomains: true, preload: true },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  xFrameOptions:  { action: 'deny' },
}))

const ALLOWED_ORIGINS = [
  'https://auto-lab-wheat.vercel.app',
  'https://admin-autolab.netlify.app',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:3000',
]

app.use(cors({
  origin: (origin, cb) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) return cb(null, true)
    logger.warn(`CORS blocked: ${origin}`)
    cb(new Error('Not allowed by CORS'))
  },
  methods:        ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'x-writer-id', 'x-writer-pass'],
  exposedHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining'],
  credentials:    true,
  maxAge:         86400,
}))

app.use(express.json({ limit: '5mb' }))
app.use(express.urlencoded({ extended: true, limit: '5mb' }))
app.use(validateContentType)
app.use(sanitize)

// ── DEBUG: log every request ──────────────────────────────────────────────
app.use((req, res, next) => {
  console.log(`>>> ${req.method} ${req.path}`)
  next()
})

app.use('/api/',      apiLimiter)
app.use('/api/auth/', authLimiter)

app.use('/api/cars',    require('./routes/cars'))
app.use('/api/posts',   require('./routes/posts'))
app.use('/api/upload',  require('./routes/upload'))
app.use('/api/auth',    require('./routes/auth'))
app.use('/api/ai',      require('./routes/ai'))
app.use('/api/agent',   require('./routes/agentRoute'))
app.use('/api/writers', require('./routes/writers'))   // ← ADD THIS LINE
app.use('/api/auth', require('./routes/otpAuth'))
app.get('/', (req, res) => {
  res.json({ status: 'ok', message: '🚀 AutoLab Backend Running!' })
})

app.use((req, res) => res.status(404).json({ error: 'Route not found' }))

// ── DEBUG error handler — shows full stack ────────────────────────────────
app.use((err, req, res, next) => {
  console.error('==================== FULL ERROR ====================')
  console.error('Message:', err.message)
  console.error('Stack:', err.stack)
  console.error('====================================================')
  res.status(err.status || 500).json({ error: err.message, stack: err.stack })
})

const https = require('https')
setInterval(() => {
  https.get('https://auto-lab-backend.onrender.com').on('error', () => {})
}, 840000)

const PORT = process.env.PORT || 5000
app.listen(PORT, () => console.log(`✅ Server running on port ${PORT}`))