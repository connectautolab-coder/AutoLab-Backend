// models/Writer.js — autolab-backend

const mongoose = require('mongoose')

const writerSchema = new mongoose.Schema({
  name: {
    type: String, required: true, trim: true,
  },
  writerId: {
    type: String, required: true, unique: true, lowercase: true, trim: true,
  },
  password: {
    type: String, required: true,
  },
  isActive: {
    type: Boolean, default: true,
  },
  postsCount: {
    type: Number, default: 0,
  },
  lastActive: {
    type: Date, default: null,
  },
}, { timestamps: true })

// Compare plain password with hashed
writerSchema.methods.comparePassword = async function (plain) {
  return bcrypt.compare(plain, this.password)
}

module.exports = mongoose.model('Writer', writerSchema)