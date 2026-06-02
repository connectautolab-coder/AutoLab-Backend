// routes/upload.js
const express    = require('express')
const router     = express.Router()
const cloudinary = require('cloudinary').v2
const multer     = require('multer')
const bcrypt     = require('bcryptjs')
const User       = require('../models/User')
const Writer     = require('../models/Writer')   // ← NEW
const { protect, adminOnly } = require('../middleware/auth')
const { uploadLimiter }      = require('../middleware/rateLimiter')

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

const upload = multer({
  storage: multer.memoryStorage(),
  limits:  { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg']
    if (!allowed.includes(file.mimetype))
      return cb(new Error('Only JPG, PNG, WEBP images allowed'), false)
    cb(null, true)
  }
})

// ── Allow admin JWT OR writer session ─────────────────────────────────────
async function allowAdminOrWriter(req, res, next) {
  try {
    const writerId   = req.headers['x-writer-id']
    const writerPass = req.headers['x-writer-pass']

    // Writer session path
    if (writerId && writerPass) {
      const writer = await Writer.findOne({ writerId })  // ← FIXED: was User.findOne({ writerId, role: 'writer' })
      if (!writer)        return res.status(401).json({ error: 'Invalid writer credentials' })
      if (!writer.isActive) return res.status(403).json({ error: 'Writer account is deactivated' })
      const match = await bcrypt.compare(writerPass, writer.password)
      if (!match)         return res.status(401).json({ error: 'Invalid writer credentials' })
      req.user = { id: writer._id, role: 'writer' }
      return next()
    }

    // Admin JWT path
    const header = req.headers.authorization
    if (!header || !header.startsWith('Bearer '))
      return res.status(401).json({ error: 'No token — access denied' })

    const jwt   = require('jsonwebtoken')
    const token = header.split(' ')[1]
    if (!token || token.split('.').length !== 3)
      return res.status(401).json({ error: 'Malformed token' })

    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer:     'autolab-india',
    })

    if (!decoded || decoded.role !== 'admin')
      return res.status(403).json({ error: 'Admin access only' })

    req.user = decoded
    return next()

  } catch (err) {
    if (err.name === 'TokenExpiredError')
      return res.status(401).json({ error: 'Token expired', code: 'TOKEN_EXPIRED' })
    return res.status(401).json({ error: 'Invalid token' })
  }
}

// POST /api/upload — admin or writer
router.post('/', uploadLimiter, allowAdminOrWriter, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No image file provided' })

    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        { folder: 'autolab', resource_type: 'image', quality: 'auto', fetch_format: 'auto' },
        (error, result) => error ? reject(error) : resolve(result)
      ).end(req.file.buffer)
    })

    res.json({ url: result.secure_url, public_id: result.public_id })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.use((err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE')
    return res.status(400).json({ error: 'File too large — max 5MB' })
  res.status(400).json({ error: err.message })
})

module.exports = router