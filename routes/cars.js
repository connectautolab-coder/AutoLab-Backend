// routes/cars.js  (SECURE VERSION)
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
    } = req.query

    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100)
    const safePage  = Math.max(Number(page) || 1, 1)

    let query = {}

    // Enum filters — only allow known values (NoSQL injection safe)
    const TYPES         = ['SUV','Hatchback','Sedan','MUV','Luxury','Electric','Pickup']
    const FUELS         = ['Petrol','Diesel','CNG','Electric','Hybrid','LPG']
    const TRANSMISSIONS = ['Manual','Automatic','AMT','CVT','DCT']

    if (brand && typeof brand === 'string')
      query.brand = { $regex: escapeRegex(brand.slice(0, 60)), $options: 'i' }
    if (type && TYPES.includes(type))               query.type         = type
    if (fuel && FUELS.includes(fuel))               query.fuel         = fuel
    if (transmission && TRANSMISSIONS.includes(transmission)) query.transmission = transmission
    if (budgetSlot && typeof budgetSlot === 'string') query.budgetSlot = budgetSlot.slice(0, 50)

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

    const skip  = (safePage - 1) * safeLimit
    const [cars, total] = await Promise.all([
      Car.find(query).sort({ createdAt: -1 }).skip(skip).limit(safeLimit),
      Car.countDocuments(query),
    ])

    res.json({ cars, total, page: safePage, limit: safeLimit })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET single car (public) ────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: 'Invalid car ID' })
    const car = await Car.findById(req.params.id)
    if (!car) return res.status(404).json({ error: 'Car not found' })
    res.json(car)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST add car (admin only) ──────────────────────────────────────────────
router.post('/', writeLimiter, protect, adminOnly, validateCar, async (req, res) => {
  try {
    const data = { ...req.body }
    if (data.price && !data.budgetSlot) data.budgetSlot = getBudgetSlot(data.price)
    const car = new Car(data)
    await car.save()
    res.status(201).json(car)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── PUT update car (admin only) ────────────────────────────────────────────
router.put('/:id', writeLimiter, protect, adminOnly, validateCar, async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: 'Invalid car ID' })
    const data = { ...req.body }
    if (data.price) data.budgetSlot = getBudgetSlot(data.price)
    const car = await Car.findByIdAndUpdate(req.params.id, data, { new: true, runValidators: true })
    if (!car) return res.status(404).json({ error: 'Car not found' })
    res.json(car)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── DELETE car (admin only) ────────────────────────────────────────────────
router.delete('/:id', writeLimiter, protect, adminOnly, async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: 'Invalid car ID' })
    const car = await Car.findByIdAndDelete(req.params.id)
    if (!car) return res.status(404).json({ error: 'Car not found' })
    res.json({ message: 'Car deleted' })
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