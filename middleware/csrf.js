// middleware/csrf.js
// Place at: autolab-backend/middleware/csrf.js
// CSRF protection for state-changing requests (POST, PUT, DELETE)

const crypto = require('crypto')

// Generate a secure random CSRF token
const generateToken = () => crypto.randomBytes(32).toString('hex')

// Store active tokens in memory (works fine for single-server Render deployment)
// For multi-server, replace with Redis
const tokenStore = new Map()
const TOKEN_TTL  = 60 * 60 * 1000 // 1 hour

// Clean expired tokens every 30 minutes
setInterval(() => {
  const now = Date.now()
  for (const [token, expiry] of tokenStore.entries()) {
    if (now > expiry) tokenStore.delete(token)
  }
}, 30 * 60 * 1000)

// GET /api/csrf-token — frontend calls this to get a token
const csrfTokenRoute = (req, res) => {
  const token  = generateToken()
  tokenStore.set(token, Date.now() + TOKEN_TTL)
  res.json({ csrfToken: token })
}

// Middleware — validates CSRF token on POST, PUT, DELETE
const csrfProtect = (req, res, next) => {
  // Skip GET, HEAD, OPTIONS — they are safe methods
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()

  // Skip upload route (multipart form — token sent differently)
  if (req.path.startsWith('/api/upload')) return next()

  const token = req.headers['x-csrf-token'] || req.body?._csrf
  if (!token) return res.status(403).json({ error: 'CSRF token missing' })

  if (!tokenStore.has(token)) return res.status(403).json({ error: 'Invalid or expired CSRF token' })

  // One-time use — delete after validation
  tokenStore.delete(token)
  next()
}

module.exports = { csrfTokenRoute, csrfProtect }