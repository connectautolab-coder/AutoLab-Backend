// routes/cars.js
// Place at: autolab-backend/routes/cars.js

const express  = require('express')
const router   = express.Router()
const Car      = require('../models/Car')
const { protect, adminOnly } = require('../middleware/auth')
const { validateCar }        = require('../middleware/validate')
const { writeLimiter }       = require('../middleware/rateLimiter')

const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// ── GET all cars (PUBLIC — no auth needed) ────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const {
      brand, type, fuel, transmission, budgetSlot,
      isMostSearched, mostSearchedTag, isNewLaunch, isFeatured,
      minPrice, maxPrice, search,
      limit = 20, page = 1,
    } = req.query

    const TYPES      = ['SUV','Hatchback','Sedan','MUV','Luxury','Electric','Pickup']
    const FUELS      = ['Petrol','Diesel','CNG','Electric','Hybrid','LPG']
    const TRANS      = ['Manual','Automatic','AMT','CVT','DCT']

    // Public: show approved cars OR cars with no status (admin-added before this update)
    let query = { $or: [{ status: 'approved' }, { status: { $exists: false } }, { status: null }] }
    if (req.query.all === 'true') query = {}  // admin sees all

    if (brand  && typeof brand  === 'string') query.brand = { $regex: escapeRegex(brand.slice(0,60)),  $options:'i' }
    if (type   && TYPES.includes(type))        query.type  = type
    if (fuel   && FUELS.includes(fuel))        query.fuel  = fuel
    if (transmission && TRANS.includes(transmission)) query.transmission = transmission
    if (budgetSlot)    query.budgetSlot    = budgetSlot
    if (isMostSearched === 'true')  query.isMostSearched = true
    if (mostSearchedTag && TYPES.includes(mostSearchedTag)) query.mostSearchedTag = mostSearchedTag
    if (isNewLaunch === 'true')     query.isNewLaunch = true
    if (isFeatured  === 'true')     query.isFeatured  = true

    if (minPrice || maxPrice) {
      query.price = {}
      if (minPrice) query.price.$gte = Math.max(Number(minPrice)||0, 0)
      if (maxPrice) query.price.$lte = Math.min(Number(maxPrice)||100000000, 100000000)
    }

    if (search && typeof search === 'string') {
      const s = escapeRegex(search.slice(0,100))
      query.$or = [
        { name:  { $regex:s, $options:'i' } },
        { brand: { $regex:s, $options:'i' } },
        { type:  { $regex:s, $options:'i' } },
        { tags:  { $in:[new RegExp(s,'i')] } },
      ]
    }

    // Allow limit up to 2000
    const safeLimit = Math.min(Math.max(Number(limit)||20, 1), 2000)
    const safePage  = Math.max(Number(page)||1, 1)
    const skip      = (safePage - 1) * safeLimit

    const [cars, total] = await Promise.all([
      Car.find(query).sort({ createdAt:-1 }).skip(skip).limit(safeLimit),
      Car.countDocuments(query),
    ])

    res.json({ cars, total, page:safePage, limit:safeLimit })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET single car (PUBLIC) ───────────────────────────────────────────────
router.get('/suggestions', async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || typeof q !== 'string') {
      return res.json([]);
    }
    const searchTerm = escapeRegex(q.slice(0, 50));
    const cars = await Car.find({ name: { $regex: searchTerm, $options: 'i' } })
                          .limit(10)
                          .select('name'); // Only select the name field
    res.json(cars.map(car => car.name));
  } catch (err) {
    res.status(500).json({ error: 'Server error fetching suggestions' });
  }
});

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

// ── POST add car (ADMIN ONLY) ─────────────────────────────────────────────
router.post('/', writeLimiter, protect, adminOnly, async (req, res) => {
  try {
    const data = { ...req.body }
    if (data.price && !data.budgetSlot) data.budgetSlot = getBudget(data.price)
    const car = new Car(data)
    await car.save()
    res.status(201).json(car)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── PUT update car (ADMIN ONLY) ───────────────────────────────────────────
router.put('/:id', writeLimiter, protect, adminOnly, async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: 'Invalid car ID' })
    const data = { ...req.body }
    if (data.price) data.budgetSlot = getBudget(data.price)
    const car = await Car.findByIdAndUpdate(req.params.id, data, { new:true })
    if (!car) return res.status(404).json({ error: 'Car not found' })
    res.json(car)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── DELETE car (ADMIN ONLY) ───────────────────────────────────────────────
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

// ── Writer session middleware ─────────────────────────────────────────────
function writerSession(req, res, next) {
  const writerId   = req.headers['x-writer-id']
  const writerPass = req.headers['x-writer-pass']
  if (!writerId || !writerPass) return res.status(401).json({ error: 'Writer credentials required' })
  req.writerId   = writerId
  req.writerPass = writerPass
  next()
}

async function verifyWriter(writerId, writerPass) {
  const bcrypt = require('bcryptjs')
  const User   = require('../models/User')
  const writer = await User.findOne({ writerId, role: 'writer' })
  if (!writer) return null
  const match = await bcrypt.compare(writerPass, writer.password)
  return match ? writer : null
}

// ── GET writer's own submitted cars ───────────────────────────────────────
router.get('/writer/my-cars', writerSession, async (req, res) => {
  try {
    const writer = await verifyWriter(req.writerId, req.writerPass)
    if (!writer) return res.status(401).json({ error: 'Invalid credentials' })
    const cars = await Car.find({ writerId: req.writerId }).sort({ createdAt: -1 })
    res.json({ cars, total: cars.length })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST writer submits a car for approval ────────────────────────────────
router.post('/writer/submit', writeLimiter, writerSession, async (req, res) => {
  try {
    const writer = await verifyWriter(req.writerId, req.writerPass)
    if (!writer) return res.status(401).json({ error: 'Invalid credentials' })

    const data = { ...req.body }
    if (!data.name?.trim())  return res.status(400).json({ error: 'Car name is required' })
    if (!data.brand)         return res.status(400).json({ error: 'Brand is required' })
    if (!data.price)         return res.status(400).json({ error: 'Price is required' })

    if (data.price) data.budgetSlot = getBudget(data.price)

    const car = new Car({
      ...data,
      writerId:   writer.writerId,
      writerName: writer.name,
      status:     'pending',   // needs admin approval
    })
    await car.save()
    res.status(201).json(car)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST admin approves a car ─────────────────────────────────────────────
router.post('/:id/approve', writeLimiter, protect, adminOnly, async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: 'Invalid car ID' })
    const car = await Car.findByIdAndUpdate(
      req.params.id,
      { status: 'approved', rejectionReason: '' },
      { new: true }
    )
    if (!car) return res.status(404).json({ error: 'Car not found' })
    res.json({ message: 'Car approved', car })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST admin rejects a car ──────────────────────────────────────────────
router.post('/:id/reject', writeLimiter, protect, adminOnly, async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: 'Invalid car ID' })
    const { reason } = req.body
    const car = await Car.findByIdAndUpdate(
      req.params.id,
      { status: 'rejected', rejectionReason: reason || '' },
      { new: true }
    )
    if (!car) return res.status(404).json({ error: 'Car not found' })
    res.json({ message: 'Car rejected', car })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

function getBudget(price) {
  const p = Number(price)
  if (p < 500000)  return 'Under \u20b95L'
  if (p < 1000000) return '\u20b95L \u2013 \u20b910L'
  if (p < 2000000) return '\u20b910L \u2013 \u20b920L'
  if (p < 4000000) return '\u20b920L \u2013 \u20b940L'
  if (p < 8000000) return '\u20b940L \u2013 \u20b980L'
  return 'Above \u20b980L'
}

module.exports = router