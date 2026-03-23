// middleware/httpsRedirect.js
// Place at: autolab-backend/middleware/httpsRedirect.js
// Forces HTTPS in production + validates request origin

const httpsRedirect = (req, res, next) => {
  // Only enforce in production (not localhost dev)
  if (process.env.NODE_ENV !== 'production') return next()

  // Render.com sets x-forwarded-proto header
  const proto = req.headers['x-forwarded-proto']
  if (proto && proto !== 'https') {
    return res.redirect(301, `https://${req.headers.host}${req.url}`)
  }

  next()
}

// Validate Content-Type on POST/PUT requests
const validateContentType = (req, res, next) => {
  if (['POST', 'PUT'].includes(req.method)) {
    const ct = req.headers['content-type'] || ''
    // Allow JSON and multipart (for file uploads)
    if (!ct.includes('application/json') && !ct.includes('multipart/form-data')) {
      return res.status(415).json({ error: 'Unsupported Media Type — use application/json' })
    }
  }
  next()
}

module.exports = { httpsRedirect, validateContentType }