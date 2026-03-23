// routes/upload.js  (SECURE VERSION)
// Place at: autolab-backend/routes/upload.js

const express    = require('express')
const router     = express.Router()
const cloudinary = require('cloudinary').v2
const multer     = require('multer')
const { protect, adminOnly } = require('../middleware/auth')
const { uploadLimiter }      = require('../middleware/rateLimiter')

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

// Only images, max 5MB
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

// POST /api/upload — admin only
router.post('/', uploadLimiter, protect, adminOnly, upload.single('image'), async (req, res) => {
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

// Multer error handler
router.use((err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE')
    return res.status(400).json({ error: 'File too large — max 5MB' })
  res.status(400).json({ error: err.message })
})

module.exports = router