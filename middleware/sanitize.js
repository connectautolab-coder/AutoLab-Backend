// middleware/sanitize.js
// Place at: autolab-backend/middleware/sanitize.js
// Prevents NoSQL injection, XSS, and prototype pollution

const sanitizeString = (val) => {
  if (typeof val !== 'string') return val
  return val
    .replace(/\$\{/g, '')                          // template injection
    .replace(/\$\[/g, '')                          // MongoDB operator
    .replace(/<script[^>]*>.*?<\/script>/gi, '')   // XSS script tags
    .replace(/javascript:/gi, '')                  // XSS javascript: protocol
    .replace(/on\w+=/gi, '')                       // XSS event handlers
    .trim()
}

const sanitizeValue = (val) => {
  if (typeof val === 'string')        return sanitizeString(val)
  if (Array.isArray(val))             return val.map(sanitizeValue)
  if (val && typeof val === 'object') return sanitizeObject(val)
  return val
}

const sanitizeObject = (obj) => {
  if (!obj || typeof obj !== 'object') return obj

  const clean = {}
  for (const key of Object.keys(obj)) {
    // Skip prototype pollution keys
    if (['__proto__', 'constructor', 'prototype'].includes(key)) continue
    // Strip dangerous key prefixes (MongoDB operators)
    const safeKey = key.startsWith('$') ? key.slice(1) : key
    clean[safeKey] = sanitizeValue(obj[key])
  }
  return clean
}

const sanitize = (req, res, next) => {
  if (req.body   && typeof req.body   === 'object') req.body   = sanitizeObject(req.body)
  if (req.query  && typeof req.query  === 'object') req.query  = sanitizeObject(req.query)
  if (req.params && typeof req.params === 'object') req.params = sanitizeObject(req.params)
  next()
}

module.exports = sanitize