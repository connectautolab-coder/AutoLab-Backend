// models/Post.js
// Place at: autolab-backend/models/Post.js

const mongoose = require('mongoose')

const postSchema = new mongoose.Schema({
  title:     { type: String, required: true },
  content:   { type: String, required: true },
  category:  {
    type: String,
    enum: ['launch', 'review', 'comparison', 'industry', 'techtips'],
    required: true,
  },

  // ── Images (up to 10) ────────────────────────────────────────────────────
  thumbnail: { type: String },
  images:    [{ type: String }],  // max 10 images

  // ── Post details ──────────────────────────────────────────────────────────
  price:     { type: String, default: '' },  // e.g. "₹10.99L onwards"
  author:    { type: String, default: 'AutoLab Team' },
  rating:    { type: Number },
  cars:      [{ type: String }],
  tags:      [{ type: String }],

  // ── Writer tracking ───────────────────────────────────────────────────────
  writerId:    { type: String, default: null },   // "u1", "u2", "u3"
  writerName:  { type: String, default: null },

  // ── Approval system ───────────────────────────────────────────────────────
  // status: draft (writer saved) | pending (writer submitted) | approved | rejected
  status:    { type: String, enum: ['draft', 'pending', 'approved', 'rejected'], default: 'draft' },
  published: { type: Boolean, default: false },
  rejectionReason: { type: String, default: '' },

  views:     { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
})

// Auto-update updatedAt
postSchema.pre('save', function (next) {
  this.updatedAt = new Date()
  next()
})

// Index for faster queries
postSchema.index({ status: 1 })
postSchema.index({ writerId: 1 })
postSchema.index({ published: 1 })

module.exports = mongoose.model('Post', postSchema)