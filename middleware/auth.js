// middleware/auth.js
// Place at: autolab-backend/middleware/auth.js

const jwt = require('jsonwebtoken')
const { logSecurityEvent } = require('./logger')

const protect = (req, res, next) => {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer '))
    return res.status(401).json({ error: 'No token — access denied' })

  const token = header.split(' ')[1]
  if (!token || token.split('.').length !== 3)
    return res.status(401).json({ error: 'Malformed token' })

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer:     'autolab-india',
    })
    req.user = decoded
    next()
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired', code: 'TOKEN_EXPIRED' })
    }
    logSecurityEvent('INVALID_TOKEN_ATTEMPT', { ip: req.ip })
    return res.status(401).json({ error: 'Invalid token' })
  }
}

const adminOnly = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    logSecurityEvent('UNAUTHORIZED_ADMIN_ACCESS', { userId: req.user?.id, ip: req.ip })
    return res.status(403).json({ error: 'Admin access only' })
  }
  next()
}

module.exports = { protect, adminOnly }