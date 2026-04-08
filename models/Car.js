// models/Car.js
// Place at: autolab-backend/models/Car.js

const mongoose = require('mongoose')

const carSchema = new mongoose.Schema({
  name:             { type: String, required: true },
  brand:            { type: String, required: true },
  model:            { type: String, default: '' },
  variant:          { type: String, default: '' },  // ← NEW: e.g. "XZ Plus", "Sigma 1.2L MT"
  type:             { type: String, enum: ['SUV','Hatchback','Sedan','MUV','Luxury','Electric','Pickup',''], default: '' },
  price:            { type: Number, default: 0 },
  engine:           { type: String, default: '' },
  mileage:          { type: String, default: '' },
  fuel:             { type: String, enum: ['Petrol','Diesel','CNG','Electric','Hybrid','LPG',''], default: '' },
  transmission:     { type: String, enum: ['Manual','Automatic','AMT','CVT','DCT',''], default: '' },
  seats:            { type: Number, default: 5 },
  year:             { type: Number, default: 2024 },
  rating:           { type: Number, default: 0 },
  images:           [{ type: String }],
  specs:            { type: Object, default: {} },
  tags:             [{ type: String }],
  description:      { type: String, default: '' },

  // ── Visibility flags ─────────────────────────────────────────────────
  isNewLaunch:      { type: Boolean, default: false },
  isFeatured:       { type: Boolean, default: false },
  isMostSearched:   { type: Boolean, default: false },
  mostSearchedTag:  { type: String, default: '' },

  // ── Budget (auto-calculated from price) ───────────────────────────────
  budgetSlot:       { type: String, default: '' },

  // ── Writer submission & approval ──────────────────────────────────────
  status:           { type: String, enum: ['approved','pending','rejected'], default: 'approved' },
  writerId:         { type: String, default: null },
  writerName:       { type: String, default: null },
  rejectionReason:  { type: String, default: '' },

  createdAt:        { type: Date, default: Date.now }
}, { strict: false })  // strict:false allows extra fields from CSV import

// ── Indexes for fast filtering at 1000+ cars ──────────────────────────────
carSchema.index({ type: 1 })
carSchema.index({ budgetSlot: 1 })
carSchema.index({ brand: 1 })
carSchema.index({ isFeatured: 1 })
carSchema.index({ isMostSearched: 1 })
carSchema.index({ isNewLaunch: 1 })
carSchema.index({ price: 1 })
carSchema.index({ createdAt: -1 })

module.exports = mongoose.model('Car', carSchema)