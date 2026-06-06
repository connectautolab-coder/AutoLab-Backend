// routes/cars.js
// Place at: autolab-backend/routes/cars.js

const express  = require('express')
const router   = express.Router()
const Car      = require('../models/Car')
const Writer   = require('../models/Writer') // ✅ ADDED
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

    let query = { $or: [{ status: 'approved' }, { status: { $exists: false } }, { status: null }] }
    if (req.query.all === 'true') query = {}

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

// ── GET suggestions (PUBLIC) ──────────────────────────────────────────────
router.get('/suggestions', async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || typeof q !== 'string') return res.json([]);
    const searchTerm = escapeRegex(q.slice(0, 50));
    const cars = await Car.find({ name: { $regex: searchTerm, $options: 'i' } })
                          .limit(10).select('name');
    res.json(cars.map(car => car.name));
  } catch (err) {
    res.status(500).json({ error: 'Server error fetching suggestions' });
  }
});

// ── Writer session middleware ─────────────────────────────────────────────
function writerSession(req, res, next) {
  const writerId   = req.headers['x-writer-id']
  const writerPass = req.headers['x-writer-pass']
  if (!writerId || !writerPass) return res.status(401).json({ error: 'Writer credentials required' })
  req.writerId   = writerId
  req.writerPass = writerPass
  next()
}

// ✅ FIXED: now queries Writer model, not User model
async function verifyWriter(writerId, writerPass) {
  const bcrypt = require('bcryptjs')
  const writer = await Writer.findOne({ writerId })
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
      status:     'pending',
    })
    await car.save()
    res.status(201).json(car)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})
router.put('/writer/:id', writerSession, async (req, res) => {
  try {
    const writer = await verifyWriter(
      req.writerId,
      req.writerPass
    )
// done
    if (!writer)
      return res.status(401).json({
        error: 'Invalid credentials'
      })

    const car = await Car.findById(req.params.id)

    if (!car)
      return res.status(404).json({
        error: 'Car not found'
      })

    if (car.writerId !== req.writerId)
      return res.status(403).json({
        error: 'You can edit only your own cars'
      })

    if (car.status === 'approved')
      return res.status(403).json({
        error: 'Approved cars cannot be edited'
      })

    Object.assign(car, req.body)

    car.status = 'pending'
    car.rejectionReason = ''

    if (car.price)
      car.budgetSlot = getBudget(car.price)

    await car.save()

    res.json(car)

  } catch (err) {
    res.status(500).json({
      error: err.message
    })
  }
})
// ── GET single car (PUBLIC) ───────────────────────────────────────────────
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
  if (p < 500000)  return 'Under ₹5L'
  if (p < 1000000) return '₹5L – ₹10L'
  if (p < 2000000) return '₹10L – ₹20L'
  if (p < 4000000) return '₹20L – ₹40L'
  if (p < 8000000) return '₹40L – ₹80L'
  return 'Above ₹80L'
}

module.exports = router