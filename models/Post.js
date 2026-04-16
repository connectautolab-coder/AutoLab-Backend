// models/Post.js
const mongoose = require('mongoose')

const postSchema = new mongoose.Schema({
  title:     { type: String, required: true },
  content:   { type: String, required: true },
  category:  {
    type: String,
    enum: ['launch', 'review', 'comparison', 'industry', 'techtips'],
    required: true,
  },
  thumbnail: { type: String },
  images:    [{ type: String }],
  price:     { type: String, default: '' },
  author:    { type: String, default: 'AutoLab Team' },
  rating:    { type: Number },
  cars:      [{ type: String }],
  tags:      [{ type: String }],
  writerId:    { type: String, default: null },
  writerName:  { type: String, default: null },
  status:    { type: String, enum: ['draft', 'pending', 'approved', 'rejected'], default: 'draft' },
  published: { type: Boolean, default: false },
  rejectionReason: { type: String, default: '' },
  views:     { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
})

// FIXED: renamed 'next' to 'done' to avoid naming conflicts
postSchema.pre('save', function (done) {
  this.updatedAt = new Date()
  done()
})

postSchema.index({ status: 1 })
postSchema.index({ writerId: 1 })
postSchema.index({ published: 1 })

module.exports = mongoose.model('Post', postSchema)