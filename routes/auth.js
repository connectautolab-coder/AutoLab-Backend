// routes/auth.js — autolab-backend

const express  = require('express')
const router   = express.Router()
const bcrypt   = require('bcryptjs')
const jwt      = require('jsonwebtoken')
const crypto   = require('crypto')
const User     = require('../models/User')
const Writer   = require('../models/Writer')   // ← NEW
const { validateRegister, validateLogin } = require('../middleware/validate')
const { accountLockCheck }               = require('../middleware/accountLock')
const { logSecurityEvent }               = require('../middleware/logger')
const { protect }                        = require('../middleware/auth')

// ── Token helpers ──────────────────────────────────────────────────────────
const signAccessToken = (user) => jwt.sign(
  { id: user._id, role: user.role },
  process.env.JWT_SECRET,
  { expiresIn: '7d', algorithm: 'HS256', issuer: 'autolab-india' }
)

const signRefreshToken = (user) => jwt.sign(
  { id: user._id },
  process.env.JWT_REFRESH_SECRET,
  { expiresIn: '7d', algorithm: 'HS256', issuer: 'autolab-india' }
)

const clientInfo = (req) => ({
  ip:        req.ip,
  userAgent: req.headers['user-agent']?.slice(0, 100) || 'unknown',
})

// ── REGISTER ───────────────────────────────────────────────────────────────
router.post('/register', validateRegister, async (req, res) => {
  try {
    const { name, email, password } = req.body
    const exists = await User.findOne({ email })
    if (exists) return res.status(400).json({ error: 'Email already registered' })

    const hashed      = await bcrypt.hash(password, 12)
    const verifyToken = crypto.randomBytes(32).toString('hex')

    const user = new User({
      name,
      email,
      password:    hashed,
      verifyToken,
      isVerified:  false,
    })
    await user.save()

    const accessToken  = signAccessToken(user)
    const refreshToken = signRefreshToken(user)

    user.refreshTokens.push(refreshToken)
    await user.save()

    logSecurityEvent('USER_REGISTERED', { email, ...clientInfo(req) })

    res.status(201).json({
      accessToken,
      refreshToken,
      user: { id: user._id, name, email, role: user.role },
      message: 'Registered successfully',
    })
  } catch (err) {
    res.status(500).json({ error: 'Registration failed' })
  }
})

// ── LOGIN ──────────────────────────────────────────────────────────────────
router.post('/login', validateLogin, async (req, res) => {
  try {
    const { email, password } = req.body
    const user = await User.findOne({ email })

    if (!user) {
      logSecurityEvent('LOGIN_UNKNOWN_EMAIL', { email, ...clientInfo(req) })
      return res.status(400).json({ error: 'Invalid email or password' })
    }

    const lockResponse = await accountLockCheck(user, res)
    if (lockResponse) {
      logSecurityEvent('LOGIN_LOCKED_ACCOUNT', { email, ...clientInfo(req) })
      return
    }

    const match = await bcrypt.compare(password, user.password)
    if (!match) {
      await user.incLoginAttempts()
      const remaining = Math.max(0, 5 - (user.loginAttempts + 1))
      logSecurityEvent('LOGIN_WRONG_PASSWORD', { email, attempts: user.loginAttempts + 1, ...clientInfo(req) })
      return res.status(400).json({
        error:     'Invalid email or password',
        remaining: remaining > 0 ? `${remaining} attempt(s) left before lockout` : 'Account will be locked',
      })
    }

    await user.resetLoginAttempts()

    const accessToken  = signAccessToken(user)
    const refreshToken = signRefreshToken(user)

    user.refreshTokens = [...user.refreshTokens.slice(-4), refreshToken]
    await user.save()

    logSecurityEvent('LOGIN_SUCCESS', { email, ...clientInfo(req) })

    res.json({
      accessToken,
      refreshToken,
      user: { id: user._id, name: user.name, email, role: user.role },
    })
  } catch (err) {
    res.status(500).json({ error: 'Login failed' })
  }
})

// ── WRITER LOGIN ───────────────────────────────────────────────────────────
router.post('/writer-login', async (req, res) => {
  try {
    const { writerId, password } = req.body
    if (!writerId || !password)
      return res.status(400).json({ error: 'Writer ID and password are required' })

    const writer = await Writer.findOne({ writerId: writerId.toLowerCase() })
    if (!writer) {
      logSecurityEvent('WRITER_LOGIN_UNKNOWN_ID', { writerId, ...clientInfo(req) })
      return res.status(400).json({ error: 'Invalid ID or password' })
    }

    if (!writer.isActive)
      return res.status(403).json({ error: 'Your account has been deactivated. Contact admin.' })

    const match = await bcrypt.compare(password, writer.password)
    if (!match) {
      logSecurityEvent('WRITER_LOGIN_WRONG_PASSWORD', { writerId, ...clientInfo(req) })
      return res.status(400).json({ error: 'Invalid ID or password' })
    }

    // update last active
    writer.lastActive = new Date()
    await writer.save()

    logSecurityEvent('WRITER_LOGIN_SUCCESS', { writerId, ...clientInfo(req) })

    res.json({
      success:  true,
      writerId: writer.writerId,
      name:     writer.name,
    })
  } catch (err) {
    res.status(500).json({ error: 'Login failed' })
  }
})

// ── REFRESH TOKEN ──────────────────────────────────────────────────────────
router.post('/refresh', async (req, res) => {
  try {
    const { refreshToken } = req.body
    if (!refreshToken) return res.status(401).json({ error: 'Refresh token required' })

    let decoded
    try {
      decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET, {
        algorithms: ['HS256'],
        issuer:     'autolab-india',
      })
    } catch {
      return res.status(401).json({ error: 'Invalid or expired refresh token' })
    }

    const user = await User.findById(decoded.id)
    if (!user || !user.refreshTokens.includes(refreshToken)) {
      logSecurityEvent('REFRESH_TOKEN_REUSE', { userId: decoded.id, ...clientInfo(req) })
      if (user) { user.refreshTokens = []; await user.save() }
      return res.status(401).json({ error: 'Refresh token invalid — please login again' })
    }

    const newAccessToken  = signAccessToken(user)
    const newRefreshToken = signRefreshToken(user)

    user.refreshTokens = user.refreshTokens.filter(t => t !== refreshToken)
    user.refreshTokens.push(newRefreshToken)
    await user.save()

    res.json({ accessToken: newAccessToken, refreshToken: newRefreshToken })
  } catch (err) {
    res.status(500).json({ error: 'Token refresh failed' })
  }
})

// ── LOGOUT ─────────────────────────────────────────────────────────────────
router.post('/logout', protect, async (req, res) => {
  try {
    const { refreshToken } = req.body
    const user = await User.findById(req.user.id)
    if (user) {
      user.refreshTokens = user.refreshTokens.filter(t => t !== refreshToken)
      await user.save()
    }
    logSecurityEvent('LOGOUT', { userId: req.user.id, ...clientInfo(req) })
    res.json({ message: 'Logged out successfully' })
  } catch (err) {
    res.status(500).json({ error: 'Logout failed' })
  }
})

// ── LOGOUT ALL DEVICES ─────────────────────────────────────────────────────
router.post('/logout-all', protect, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user.id, { refreshTokens: [] })
    logSecurityEvent('LOGOUT_ALL_DEVICES', { userId: req.user.id, ...clientInfo(req) })
    res.json({ message: 'Logged out from all devices' })
  } catch (err) {
    res.status(500).json({ error: 'Logout failed' })
  }
})

// ── PASSWORD RESET REQUEST ─────────────────────────────────────────────────
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body
    if (!email) return res.status(400).json({ error: 'Email required' })

    const user = await User.findOne({ email })
    if (!user) return res.json({ message: 'If that email exists, a reset link was sent' })

    const resetToken  = crypto.randomBytes(32).toString('hex')
    const resetExpiry = new Date(Date.now() + 60 * 60 * 1000)

    user.resetToken       = resetToken
    user.resetTokenExpiry = resetExpiry
    await user.save()

    logSecurityEvent('PASSWORD_RESET_REQUESTED', { email, ...clientInfo(req) })
    res.json({ message: 'If that email exists, a reset link was sent' })
  } catch (err) {
    res.status(500).json({ error: 'Request failed' })
  }
})

// ── RESET PASSWORD ─────────────────────────────────────────────────────────
router.post('/reset-password', async (req, res) => {
  try {
    const { token, password } = req.body
    if (!token || !password) return res.status(400).json({ error: 'Token and password required' })
    if (password.length < 6)  return res.status(400).json({ error: 'Password too short' })

    const user = await User.findOne({
      resetToken:       token,
      resetTokenExpiry: { $gt: new Date() },
    })

    if (!user) return res.status(400).json({ error: 'Invalid or expired reset token' })

    user.password         = await bcrypt.hash(password, 12)
    user.resetToken       = null
    user.resetTokenExpiry = null
    user.refreshTokens    = []
    await user.save()

    logSecurityEvent('PASSWORD_RESET_SUCCESS', { email: user.email, ...clientInfo(req) })
    res.json({ message: 'Password reset successful — please login again' })
  } catch (err) {
    res.status(500).json({ error: 'Reset failed' })
  }
})

module.exports = router