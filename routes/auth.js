// routes/auth.js  (SECURE VERSION)
// Place at: autolab-backend/routes/auth.js

const express = require('express')
const router  = express.Router()
const bcrypt  = require('bcryptjs')
const jwt     = require('jsonwebtoken')
const User    = require('../models/User')
const { validateRegister, validateLogin } = require('../middleware/validate')

const signToken = (user) => jwt.sign(
  { id: user._id, role: user.role },
  process.env.JWT_SECRET,
  { expiresIn: '7d', algorithm: 'HS256', issuer: 'autolab-india' }
)

// ── REGISTER ───────────────────────────────────────────────────────────────
router.post('/register', validateRegister, async (req, res) => {
  try {
    const { name, email, password } = req.body
    const exists = await User.findOne({ email: email.toLowerCase() })
    if (exists) return res.status(400).json({ error: 'Email already registered' })

    const hashed = await bcrypt.hash(password, 12)
    const user   = new User({ name, email: email.toLowerCase(), password: hashed })
    await user.save()

    const token = signToken(user)
    res.status(201).json({ token, user: { id: user._id, name, email: user.email, role: user.role } })
  } catch (err) {
    res.status(500).json({ error: 'Registration failed' })
  }
})

// ── LOGIN ──────────────────────────────────────────────────────────────────
router.post('/login', validateLogin, async (req, res) => {
  try {
    const { email, password } = req.body
    const user = await User.findOne({ email: email.toLowerCase() })

    // Same error message for wrong email OR wrong password (prevent user enumeration)
    if (!user) return res.status(400).json({ error: 'Invalid email or password' })

    const match = await bcrypt.compare(password, user.password)
    if (!match) return res.status(400).json({ error: 'Invalid email or password' })

    const token = signToken(user)
    res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } })
  } catch (err) {
    res.status(500).json({ error: 'Login failed' })
  }
})

module.exports = router