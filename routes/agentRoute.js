const express = require('express')
const router  = express.Router()
const { GoogleGenerativeAI } = require('@google/generative-ai')
const Car = require('../models/Car')

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash-8b' })

// POST /api/agent/fill-car  → returns AI-generated car data (no DB save)
router.post('/fill-car', async (req, res) => {
  const { carName } = req.body
  if (!carName) return res.status(400).json({ error: 'carName is required' })

  try {
    const prompt = `You are an expert Indian automobile data assistant. Generate accurate details for: "${carName}".

RULES:
- brand: one of: Tata, Maruti Suzuki, Hyundai, Mahindra, Kia, Toyota, Honda, MG Motor, Volkswagen, Skoda, Jeep, BMW, Mercedes-Benz, Audi, Volvo, Renault, Nissan, Ford, Citroen, BYD, Lexus, Porsche, Land Rover, Ferrari, Lamborghini, Maserati, Bentley, Rolls-Royce, MINI, Isuzu, Force Motors, Mitsubishi, Tesla, Other
- type: one of: SUV, Hatchback, Sedan, MUV, Luxury, Electric, Pickup
- fuel: one of: Petrol, Diesel, CNG, Electric, Hybrid, LPG
- transmission: one of: Manual, Automatic, AMT, CVT, DCT
- price: number in Indian Rupees (just the number, no symbols)
- seats: number only
- year: current launch year as number
- budgetSlot: one of: Under ₹5L, ₹5L – ₹10L, ₹10L – ₹20L, ₹20L – ₹40L, ₹40L – ₹80L, Above ₹80L
- tags: array of relevant strings like ["SUV", "Petrol", "Family"]
- specs: object with key details like { "Max Power": "120 bhp", "Torque": "170 Nm", "Top Speed": "180 kmph" }
- rating: a realistic rating between 3.5 and 5.0
- variant: the most popular variant name e.g. "XZ Plus"
- isNewLaunch: true if launched in 2024 or 2025

Return ONLY valid JSON, no markdown, no backticks, no explanation:
{
  "name": "",
  "brand": "",
  "model": "",
  "variant": "",
  "type": "",
  "price": 0,
  "budgetSlot": "",
  "engine": "",
  "mileage": "",
  "fuel": "",
  "transmission": "",
  "seats": 5,
  "year": 2024,
  "rating": 4.0,
  "description": "",
  "tags": [],
  "specs": {},
  "isNewLaunch": false,
  "isFeatured": false
}`

    const result = await model.generateContent(prompt)
    const text = result.response.text()
    const clean = text.replace(/```json|```/g, '').trim()
    const match = clean.match(/\{[\s\S]*\}/)
    if (!match) throw new Error('No JSON found in Gemini response')

    const carData = JSON.parse(match[0])
    res.json({ success: true, data: carData })

  } catch (err) {
    console.error('Gemini error:', err)
    res.status(500).json({ error: err.message })
  }
})

// POST /api/agent/add-car  → saves to MongoDB using your existing Car model
router.post('/add-car', async (req, res) => {
  try {
    const car = new Car(req.body)
    await car.save()
    res.status(201).json({ success: true, car })
  } catch (err) {
    console.error('Save error:', err)
    res.status(500).json({ error: err.message })
  }
})

module.exports = router