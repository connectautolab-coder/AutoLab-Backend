// models/User.js
// Place at: autolab-backend/models/User.js

const mongoose = require('mongoose')

const userSchema = new mongoose.Schema({
  name:      { type: String, required: true, trim: true },
  email:     { type: String, required: true, unique: true, lowercase: true, trim: true },
  password:  { type: String, required: true },
  role:      { type: String, enum: ['user', 'admin', 'writer'], default: 'user' },
  avatar:    { type: String },
  favorites: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Car' }],

  // ── Writer specific ───────────────────────────────────────────────────────
  writerId:   { type: String, default: null },   // e.g. "u1", "u2", "u3"
  postCount:  { type: Number, default: 0 },      // total posts created

  // ── Account Lockout ──────────────────────────────────────────────────────
  loginAttempts:  { type: Number, default: 0 },
  lockUntil:      { type: Date, default: null },

  // ── Refresh Tokens (array — supports multiple devices) ───────────────────
  refreshTokens:  [{ type: String }],

  // ── Password Reset ────────────────────────────────────────────────────────
  resetToken:        { type: String, default: null },
  resetTokenExpiry:  { type: Date,   default: null },

  // ── Email Verification ────────────────────────────────────────────────────
  isVerified:        { type: Boolean, default: false },
  verifyToken:       { type: String,  default: null },

  createdAt: { type: Date, default: Date.now }
})

// Virtual — is account currently locked?
userSchema.virtual('isLocked').get(function () {
  return this.lockUntil && this.lockUntil > Date.now()
})

// Increment failed login attempts
userSchema.methods.incLoginAttempts = async function () {
  const MAX_ATTEMPTS = 5
  const LOCK_TIME    = 30 * 60 * 1000  // 30 minutes

  if (this.lockUntil && this.lockUntil < Date.now()) {
    return this.updateOne({ $set: { loginAttempts: 1, lockUntil: null } })
  }

  const updates = { $inc: { loginAttempts: 1 } }

  if (this.loginAttempts + 1 >= MAX_ATTEMPTS && !this.isLocked) {
    updates.$set = { lockUntil: new Date(Date.now() + LOCK_TIME) }
  }

  return this.updateOne(updates)
}
  // Check if user can attempt login
// Reset on successful login
userSchema.methods.resetLoginAttempts = function () {
  return this.updateOne({ $set: { loginAttempts: 0, lockUntil: null } })
}

module.exports = mongoose.model('User', userSchema)