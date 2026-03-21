const express = require('express')
const router  = express.Router()
const Car     = require('../models/Car')

// GET all cars
router.get('/', async (req, res) => {
  try {
    const { brand, type, fuel, minPrice, maxPrice, limit = 20 } = req.query
    let query = {}
    if (brand)    query.brand = brand
    if (type)     query.type  = type
    if (fuel)     query.fuel  = fuel
    if (minPrice || maxPrice) {
      query.price = {}
      if (minPrice) query.price.$gte = Number(minPrice)
      if (maxPrice) query.price.$lte = Number(maxPrice)
    }
    const cars = await Car.find(query).limit(Number(limit))
    res.json(cars)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET single car
router.get('/:id', async (req, res) => {
  try {
    const car = await Car.findById(req.params.id)
    if (!car) return res.status(404).json({ error: 'Car not found' })
    res.json(car)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST add car
router.post('/', async (req, res) => {
  try {
    const car = new Car(req.body)
    await car.save()
    res.status(201).json(car)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// PUT update car
router.put('/:id', async (req, res) => {
  try {
    const car = await Car.findByIdAndUpdate(
      req.params.id, req.body, { new: true }
    )
    res.json(car)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// DELETE car
router.delete('/:id', async (req, res) => {
  try {
    await Car.findByIdAndDelete(req.params.id)
    res.json({ message: 'Car deleted' })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})
module.exports = router