// routes/writers.js — autolab-backend
// Full Writer Management API: create, list, delete, toggle, reset password

const express = require('express')
const router  = express.Router()
const bcrypt  = require('bcryptjs')
const Writer  = require('../models/Writer')  // see model below
const { verifyAdmin } = require('../middleware/auth') // your existing admin auth middleware

// ── GET /api/writers — list all writers ───────────────────────────────────
router.get('/', verifyAdmin, async (req, res) => {
  try {
    const writers = await Writer.find()
      .select('-password')   // never send password
      .sort({ createdAt: -1 })
    res.json({ writers })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST /api/writers — create new writer ─────────────────────────────────
router.post('/', verifyAdmin, async (req, res) => {
  try {
    const { name, writerId, password } = req.body

    if (!name || !writerId || !password)
      return res.status(400).json({ error: 'name, writerId, and password are required' })

    if (password.length < 6)
      return res.status(400).json({ error: 'Password must be at least 6 characters' })

    // check duplicate
    const exists = await Writer.findOne({ writerId: writerId.toLowerCase() })
    if (exists)
      return res.status(409).json({ error: 'Writer ID already exists' })

    const hashed = await bcrypt.hash(password, 10)

    const writer = await Writer.create({
      name:     name.trim(),
      writerId: writerId.toLowerCase().trim(),
      password: hashed,
      isActive: true,
    })

    res.status(201).json({
      message: 'Writer created successfully',
      writer:  { _id: writer._id, name: writer.name, writerId: writer.writerId, isActive: writer.isActive },
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── DELETE /api/writers/:id — delete writer ───────────────────────────────
router.delete('/:id', verifyAdmin, async (req, res) => {
  try {
    const writer = await Writer.findByIdAndDelete(req.params.id)
    if (!writer) return res.status(404).json({ error: 'Writer not found' })
    res.json({ message: 'Writer deleted successfully' })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── PATCH /api/writers/:id/toggle — activate / deactivate ─────────────────
router.patch('/:id/toggle', verifyAdmin, async (req, res) => {
  try {
    const writer = await Writer.findById(req.params.id)
    if (!writer) return res.status(404).json({ error: 'Writer not found' })
    writer.isActive = !writer.isActive
    await writer.save()
    res.json({ message: `Writer ${writer.isActive ? 'activated' : 'deactivated'}`, isActive: writer.isActive })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── PATCH /api/writers/:id/reset-password — reset password ────────────────
router.patch('/:id/reset-password', verifyAdmin, async (req, res) => {
  try {
    const { password } = req.body
    if (!password || password.length < 6)
      return res.status(400).json({ error: 'Password must be at least 6 characters' })

    const hashed = await bcrypt.hash(password, 10)
    const writer  = await Writer.findByIdAndUpdate(
      req.params.id,
      { password: hashed },
      { new: true }
    )
    if (!writer) return res.status(404).json({ error: 'Writer not found' })
    res.json({ message: 'Password reset successfully' })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router