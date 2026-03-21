const mongoose = require('mongoose')

const carSchema = new mongoose.Schema({
  name:         { type: String, required: true },
  brand:        { type: String, required: true },
  type:         { type: String },
  price:        { type: Number },
  engine:       { type: String },
  mileage:      { type: String },
  fuel:         { type: String },
  transmission: { type: String },
  seats:        { type: Number },
  year:         { type: Number },
  rating:       { type: Number, default: 0 },
  images:       [{ type: String }],
  specs:        { type: Object },
  tags:         [{ type: String }],
  isNewLaunch:  { type: Boolean, default: false },
  isFeatured:   { type: Boolean, default: false },
  createdAt:    { type: Date, default: Date.now }
})

module.exports = mongoose.model('Car', carSchema)