// middleware/auth.js
// Place at: autolab-backend/middleware/auth.js

const jwt = require('jsonwebtoken')

// Verify any logged-in user
const protect = (req, res, next) => {
  const header = req.headers.authorization

  if (!header || !header.startsWith('Bearer '))
    return res.status(401).json({ error: 'No token — access denied' })

  const token = header.split(' ')[1]

  // Validate token format (JWT = 3 base64 parts separated by dots)
  if (!token || token.split('.').length !== 3)
    return res.status(401).json({ error: 'Malformed token' })

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],        // only allow HS256 — prevents algorithm switching attack
      issuer:     'autolab-india',  // token must be issued by us
    })
    req.user = decoded
    next()
  } catch (err) {
    if (err.name === 'TokenExpiredError')
      return res.status(401).json({ error: 'Token expired — please login again' })
    return res.status(401).json({ error: 'Invalid token' })
  }
}

// Verify admin role only
const adminOnly = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin')
    return res.status(403).json({ error: 'Admin access only' })
  next()
}

module.exports = { protect, adminOnly }