// middleware/sanitize.js
// Place at: autolab-backend/middleware/sanitize.js
// Prevents NoSQL injection, XSS, and prototype pollution

const sanitizeString = (val) => {
  if (typeof val !== 'string') return val
  return val
    .replace(/\$\{/g, '')         // template injection
    .replace(/\$\[/g, '')         // MongoDB operator
    .replace(/\$/g, '')            // MongoDB $ operators
    .replace(/\.\./g, '')         // path traversal
    .replace(/<script[^>]*>.*?<\/script>/gi, '')  // XSS script tags
    .replace(/javascript:/gi, '')  // XSS javascript: protocol
    .replace(/on\w+=/gi, '')       // XSS event handlers
    .trim()
}

const sanitizeValue = (val) => {
  if (typeof val === 'string')  return sanitizeString(val)
  if (Array.isArray(val))       return val.map(sanitizeValue)
  if (val && typeof val === 'object') return sanitizeObject(val)
  return val
}

const sanitizeObject = (obj) => {
  // Prevent prototype pollution
  if (obj.__proto__ || obj.constructor !== Object && obj.constructor !== undefined) {
    return {}
  }

  const clean = {}
  for (const key of Object.keys(obj)) {
    // Strip dangerous key prefixes
    const safeKey = key.replace(/^\$/, '').replace(/\./, '_')
    // Skip prototype pollution keys
    if (['__proto__', 'constructor', 'prototype'].includes(safeKey)) continue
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