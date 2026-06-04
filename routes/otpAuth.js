// routes/otpAuth.js — autolab-backend

const express = require('express')
const router  = express.Router()
const bcrypt  = require('bcryptjs')
const crypto  = require('crypto')
const User    = require('../models/User')
const { Resend } = require('resend')

const resend = new Resend(process.env.RESEND_API_KEY)

// Single in-memory OTP session
let otpSession = null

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
        <div style="padding:28px 32px;border-bottom:1px solid rgba(255,255,255,.08);">
          <h1 style="margin:0;font-size:24px;font-weight:800;color:#fff;">
            Auto<span style="color:#ff4d1c;">Lab</span>
            <span style="color:rgba(255,255,255,.4);font-weight:400;font-size:14px;margin-left:8px;">Admin</span>
          </h1>
        </div>
        <div style="padding:32px;">
          <p style="color:rgba(255,255,255,.6);font-size:15px;margin:0 0 24px;">
            You requested a password reset for your AutoLab Admin account.
            Use the OTP below to continue:
          </p>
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
router.post('/send-otp', async (req, res) => {
  try {
    const notifyEmail = process.env.ADMIN_EMAIL  // email to receive OTP
    if (!notifyEmail) return res.status(500).json({ error: 'ADMIN_EMAIL not configured in environment' })

    // Rate limit: max 3 per 10 minutes
    if (otpSession && otpSession.attempts >= 3 && otpSession.expiresAt > Date.now()) {
      return res.status(429).json({ error: 'Too many OTP requests. Please wait 10 minutes.' })
    }

    const otp       = generateOTP()
    const expiresAt = Date.now() + 10 * 60 * 1000

    otpSession = {
      otp,
      expiresAt,
      attempts:    (otpSession?.attempts || 0) + 1,
      verified:    false,
      resetToken:  null,
      resetExpiry: null,
    }

    await resend.emails.send({
      from:    'AutoLab Admin <onboarding@resend.dev>',
      to:      notifyEmail,
      subject: '🔐 AutoLab Admin — Your OTP Code',
      html:    getOTPEmailHTML(otp),
    })

    console.log(`✅ OTP sent to ${notifyEmail}`)
    res.json({ message: 'OTP sent to admin email.' })
  } catch (err) {
    console.error('OTP send error:', err)
    res.status(500).json({ error: 'Failed to send OTP. Check RESEND_API_KEY.' })
  }
})

// ── POST /api/auth/verify-otp ─────────────────────────────────────────────
router.post('/verify-otp', async (req, res) => {
  try {
    const { otp } = req.body
    if (!otp) return res.status(400).json({ error: 'OTP is required' })

    if (!otpSession)                        return res.status(400).json({ error: 'No OTP found. Request a new one.' })
    if (Date.now() > otpSession.expiresAt)  return res.status(400).json({ error: 'OTP expired. Request a new one.' })
    if (otpSession.otp !== otp.toString())  return res.status(400).json({ error: 'Invalid OTP' })

    const resetToken = crypto.randomBytes(32).toString('hex')
    otpSession = {
      ...otpSession,
      verified:    true,
      resetToken,
      resetExpiry: Date.now() + 5 * 60 * 1000,
    }

    res.json({ message: 'OTP verified', resetToken })
  } catch (err) {
    res.status(500).json({ error: 'Verification failed' })
  }
})

// ── POST /api/auth/reset-password-otp ────────────────────────────────────
router.post('/reset-password-otp', async (req, res) => {
  try {
    const { resetToken, newPassword } = req.body

    if (!resetToken || !newPassword)
      return res.status(400).json({ error: 'resetToken and newPassword are required' })
    if (newPassword.length < 6)
      return res.status(400).json({ error: 'Password must be at least 6 characters' })
    if (!otpSession || !otpSession.verified)
      return res.status(400).json({ error: 'Please verify OTP first' })
    if (otpSession.resetToken !== resetToken)
      return res.status(400).json({ error: 'Invalid reset token' })
    if (Date.now() > otpSession.resetExpiry)
      return res.status(400).json({ error: 'Reset session expired. Start again.' })

    // ✅ Find admin by role only — works regardless of which email is in DB
const admin = await User.findOne({ email: process.env.ADMIN_LOGIN_EMAIL, role: 'admin' })
    if (!admin) return res.status(404).json({ error: 'Admin account not found in database' })

    // ✅ Hash and save new password
    admin.password      = await bcrypt.hash(newPassword, 12)
    admin.refreshTokens = []  // force logout all devices
    await admin.save()

    // ✅ Clear OTP session
    otpSession = null

    console.log(`✅ Admin password reset successfully for: ${admin.email}`)
    console.log(`✅ Login with email: ${admin.email} and your new password`)

    res.json({
      message:    '✅ Password reset successfully. Please login again.',
      loginEmail: admin.email,  // send back the correct login email
    })
  } catch (err) {
    console.error('Reset error:', err)
    res.status(500).json({ error: 'Password reset failed' })
  }
})

module.exports = router