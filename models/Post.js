const mongoose = require('mongoose')

const postSchema = new mongoose.Schema({
  title:     { type: String, required: true },
  content:   { type: String, required: true },
  category:  {
    type: String,
    enum: ['launch', 'review', 'comparison', 'industry', 'techtips'],
    required: true
  },
  thumbnail: { type: String },
  author:    { type: String, default: 'AutoLab Team' },
  rating:    { type: Number },
  cars:      [{ type: String }],
  tags:      [{ type: String }],
  published: { type: Boolean, default: false },
  views:     { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now }
})

module.exports = mongoose.model('Post', postSchema) // ✅ THIS LINE FIXES EVERYTHING