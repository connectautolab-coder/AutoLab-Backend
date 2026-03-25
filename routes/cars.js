// routes/cars.js  (FIXED VERSION)
// Place at: autolab-backend/routes/cars.js

const express    = require('express')
const router     = express.Router()
const Car        = require('../models/Car')
const { protect, adminOnly }  = require('../middleware/auth')
const { validateCar }         = require('../middleware/validate')
const { writeLimiter }        = require('../middleware/rateLimiter')

// Escape regex special chars to prevent ReDoS
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// ── GET all cars (public) ──────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const {
      brand, type, fuel, transmission,
      minPrice, maxPrice, budgetSlot,
      isMostSearched, mostSearchedType,
      isNewLaunch, isFeatured,
      search,
      limit = 20, page = 1,
      all
    } = req.query

    const safePage = Math.max(Number(page) || 1, 1)

    // ✅ FIX: all=true → no limit (fetch all 375 cars)
    const isAll    = all === 'true'
    const safeLimit = isAll
      ? 0
      : Math.min(Math.max(Number(limit) || 20, 1), 100)

    let query = {}

    const TYPES         = ['SUV','Hatchback','Sedan','MUV','Luxury','Electric','Pickup']
    const FUELS         = ['Petrol','Diesel','CNG','Electric','Hybrid','LPG']
    const TRANSMISSIONS = ['Manual','Automatic','AMT','CVT','DCT']

    if (brand && typeof brand === 'string')
      query.brand = { $regex: escapeRegex(brand.slice(0, 60)), $options: 'i' }
    if (type && TYPES.includes(type))
      query.type = type
    if (fuel && FUELS.includes(fuel))
      query.fuel = fuel
    if (transmission && TRANSMISSIONS.includes(transmission))
      query.transmission = transmission
    if (budgetSlot && typeof budgetSlot === 'string')
      query.budgetSlot = budgetSlot.slice(0, 50)

    if (isMostSearched === 'true') query.isMostSearched = true
    if (mostSearchedType && TYPES.includes(mostSearchedType)) query.mostSearchedType = mostSearchedType
    if (isNewLaunch === 'true')    query.isNewLaunch = true
    if (isFeatured === 'true')     query.isFeatured  = true

    if (minPrice || maxPrice) {
      query.price = {}
      if (minPrice) query.price.$gte = Math.max(Number(minPrice) || 0, 0)
      if (maxPrice) query.price.$lte = Math.min(Number(maxPrice) || 100000000, 100000000)
    }

    if (search && typeof search === 'string') {
      const safe = escapeRegex(search.slice(0, 100))
      query.$or = [
        { name:  { $regex: safe, $options: 'i' } },
        { brand: { $regex: safe, $options: 'i' } },
        { type:  { $regex: safe, $options: 'i' } },
        { tags:  { $in: [new RegExp(safe, 'i')] } },
      ]
    }

    // ✅ FIX: skip only when paginating, not when fetching all
    const skip = isAll ? 0 : (safePage - 1) * safeLimit

    // ✅ FIX: when isAll, don't pass limit to mongoose (undefined = no limit)
    const carsQuery = Car.find(query).sort({ createdAt: -1 }).skip(skip)
    if (!isAll) carsQuery.limit(safeLimit)

    const [cars, total] = await Promise.all([
      carsQuery,
      Car.countDocuments(query),
    ])

    res.json({ cars, total, page: safePage, limit: safeLimit })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

function getBudgetSlot(price) {
  const p = Number(price)
  if (p < 500000)  return 'Under ₹5L'
  if (p < 1000000) return '₹5L – ₹10L'
  if (p < 2000000) return '₹10L – ₹20L'
  if (p < 4000000) return '₹20L – ₹40L'
  if (p < 8000000) return '₹40L – ₹80L'
  return 'Above ₹80L'
}

module.exports = router