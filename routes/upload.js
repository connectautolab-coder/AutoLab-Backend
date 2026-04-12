// routes/upload.js
// Place at: autolab-backend/routes/upload.js

const express    = require('express')
const router     = express.Router()
const cloudinary = require('cloudinary').v2
const multer     = require('multer')
const bcrypt     = require('bcryptjs')
const User       = require('../models/User')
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
  // Check writer session headers first
  const writerId   = req.headers['x-writer-id']
  const writerPass = req.headers['x-writer-pass']

  if (writerId && writerPass) {
    const writer = await User.findOne({ writerId, role: 'writer' })
    if (!writer) return res.status(401).json({ error: 'Invalid writer credentials' })
    const match = await bcrypt.compare(writerPass, writer.password)
    if (!match)  return res.status(401).json({ error: 'Invalid writer credentials' })
    req.user = { id: writer._id, role: 'writer' }
    return next()
  }

  // Fall through to admin JWT check
  return protect(req, res, () => adminOnly(req, res, next))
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