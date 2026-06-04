// routes/otpAuth.js — autolab-backend
// Add to server.js: app.use('/api/auth', require('./routes/otpAuth'))
// (it shares the /api/auth prefix with your existing auth.js)

const express = require('express')
const router  = express.Router()
const bcrypt  = require('bcryptjs')
const crypto  = require('crypto')
const User    = require('../models/User')
const { Resend } = require('resend')

const resend = new Resend(process.env.RESEND_API_KEY)

// Store OTPs in memory (good enough for admin-only use)
// { email: { otp, expiresAt, attempts } }
const otpStore = new Map()

function generateOTP() {
  return crypto.randomInt(100000, 999999).toString()
}

function getOTPEmailHTML(otp) {
  return `
    <!DOCTYPE html>
    <html>
    <head><meta charset="utf-8"></head>
    <body style="margin:0;padding:0;background:#0f0f0f;font-family:sans-serif;">
      <div style="max-width:480px;margin:40px auto;background:#1a1a1a;border-radius:16px;
        border:1px solid rgba(255,255,255,.1);overflow:hidden;">

        <!-- Header -->
        <div style="padding:28px 32px;border-bottom:1px solid rgba(255,255,255,.08);">
          <h1 style="margin:0;font-size:24px;font-weight:800;color:#fff;">
            Auto<span style="color:#ff4d1c;">Lab</span>
            <span style="color:rgba(255,255,255,.4);font-weight:400;font-size:14px;margin-left:8px;">Admin</span>
          </h1>
        </div>

        <!-- Body -->
        <div style="padding:32px;">
          <p style="color:rgba(255,255,255,.6);font-size:15px;margin:0 0 24px;">
            You requested a password reset for your AutoLab Admin account.
            Use the OTP below to continue:
          </p>

          <!-- OTP Box -->
          <div style="background:rgba(255,77,28,.08);border:2px solid rgba(255,77,28,.3);
            border-radius:12px;padding:24px;text-align:center;margin-bottom:24px;">
            <p style="color:rgba(255,255,255,.4);font-size:12px;margin:0 0 8px;
              text-transform:uppercase;letter-spacing:2px;">Your OTP Code</p>
            <p style="color:#ff4d1c;font-size:42px;font-weight:800;margin:0;
              letter-spacing:12px;font-family:monospace;">${otp}</p>
            <p style="color:rgba(255,255,255,.3);font-size:12px;margin:12px 0 0;">
              ⏱ Valid for 10 minutes only
            </p>
          </div>

          <p style="color:rgba(255,255,255,.3);font-size:13px;margin:0;">
            If you didn't request this, ignore this email. Your password won't change.
          </p>
        </div>

        <!-- Footer -->
        <div style="padding:16px 32px;background:rgba(0,0,0,.3);
          border-top:1px solid rgba(255,255,255,.06);">
          <p style="color:rgba(255,255,255,.2);font-size:11px;margin:0;">
            AutoLab India · Authorized Access Only
          </p>
        </div>
      </div>
    </body>
    </html>
  `
}

// ── POST /api/auth/send-otp ───────────────────────────────────────────────
// Admin requests OTP — only works for admin email
router.post('/send-otp', async (req, res) => {
  try {
    const { email } = req.body
    if (!email) return res.status(400).json({ error: 'Email is required' })

    // Only allow the registered admin email
    const user = await User.findOne({ email: email.toLowerCase(), role: 'admin' })
    if (!user) {
      // Return same message to prevent email enumeration
      return res.json({ message: 'If that admin email exists, an OTP has been sent.' })
    }

    // Rate limit: max 3 OTPs per 10 minutes
    const existing = otpStore.get(email)
    if (existing && existing.attempts >= 3 && existing.expiresAt > Date.now()) {
      return res.status(429).json({ error: 'Too many OTP requests. Please wait 10 minutes.' })
    }

    const otp       = generateOTP()
    const expiresAt = Date.now() + 10 * 60 * 1000  // 10 minutes

    otpStore.set(email, {
      otp,
      expiresAt,
      attempts: (existing?.attempts || 0) + 1,
      verified: false,
    })

    // Send email via Resend
    await resend.emails.send({
      from:    'AutoLab Admin <onboarding@resend.dev>',  // change to your domain when ready
      to:      email,
      subject: '🔐 AutoLab Admin — Your OTP Code',
      html:    getOTPEmailHTML(otp),
    })

    res.json({ message: 'If that admin email exists, an OTP has been sent.' })
  } catch (err) {
    console.error('OTP send error:', err)
    res.status(500).json({ error: 'Failed to send OTP' })
  }
})

// ── POST /api/auth/verify-otp ─────────────────────────────────────────────
// Verify OTP — returns a short-lived reset token
router.post('/verify-otp', async (req, res) => {
  try {
    const { email, otp } = req.body
    if (!email || !otp) return res.status(400).json({ error: 'Email and OTP are required' })

    const stored = otpStore.get(email)
    if (!stored)                        return res.status(400).json({ error: 'No OTP found. Request a new one.' })
    if (Date.now() > stored.expiresAt)  return res.status(400).json({ error: 'OTP expired. Request a new one.' })
    if (stored.otp !== otp.toString())  return res.status(400).json({ error: 'Invalid OTP' })

    // Mark as verified — gives 5 min to set new password
    const resetToken = crypto.randomBytes(32).toString('hex')
    otpStore.set(email, {
      ...stored,
      verified:   true,
      resetToken,
      resetExpiry: Date.now() + 5 * 60 * 1000,  // 5 minutes
    })

    res.json({ message: 'OTP verified', resetToken })
  } catch (err) {
    res.status(500).json({ error: 'Verification failed' })
  }
})

// ── POST /api/auth/reset-password-otp ────────────────────────────────────
// Final step: set new password using reset token from OTP verification
router.post('/reset-password-otp', async (req, res) => {
  try {
    const { email, resetToken, newPassword } = req.body
    if (!email || !resetToken || !newPassword)
      return res.status(400).json({ error: 'Email, resetToken, and newPassword are required' })

    if (newPassword.length < 6)
      return res.status(400).json({ error: 'Password must be at least 6 characters' })

    const stored = otpStore.get(email)
    if (!stored || !stored.verified)
      return res.status(400).json({ error: 'Please verify OTP first' })
    if (stored.resetToken !== resetToken)
      return res.status(400).json({ error: 'Invalid reset token' })
    if (Date.now() > stored.resetExpiry)
      return res.status(400).json({ error: 'Reset session expired. Start again.' })

    const user = await User.findOne({ email: email.toLowerCase(), role: 'admin' })
    if (!user) return res.status(404).json({ error: 'Admin not found' })

    user.password      = await bcrypt.hash(newPassword, 12)
    user.refreshTokens = []  // logout all devices
    await user.save()

    // Clear OTP store
    otpStore.delete(email)

    res.json({ message: '✅ Password reset successfully. Please login again.' })
  } catch (err) {
    res.status(500).json({ error: 'Password reset failed' })
  }
})

module.exports = router