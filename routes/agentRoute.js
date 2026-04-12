const express = require('express')
const router  = express.Router()
const Groq    = require('groq-sdk')
const Car     = require('../models/Car')

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

router.post('/fill-car', async (req, res) => {
  const { carName } = req.body
  if (!carName) return res.status(400).json({ error: 'carName is required' })

  try {
    const completion = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      messages: [
        {
          role: 'user',
          content: `You are an expert Indian automobile data assistant. Generate accurate details for: "${carName}".

RULES:
- brand: one of: Tata, Maruti Suzuki, Hyundai, Mahindra, Kia, Toyota, Honda, MG Motor, Volkswagen, Skoda, Jeep, BMW, Mercedes-Benz, Audi, Volvo, Renault, Nissan, Ford, Citroen, BYD, Lexus, Porsche, Land Rover, Ferrari, Lamborghini, Maserati, Bentley, Rolls-Royce, MINI, Isuzu, Force Motors, Mitsubishi, Tesla, Other
- type: one of: SUV, Hatchback, Sedan, MUV, Luxury, Electric, Pickup
- fuel: one of: Petrol, Diesel, CNG, Electric, Hybrid, LPG
- transmission: one of: Manual, Automatic, AMT, CVT, DCT
- transmissions: array from: Manual, Automatic, AMT, CVT, DCT
- price: number in Indian Rupees only (no symbols)
- seats: number only
- year: number only
- budgetSlot: one of: Under ₹5L, ₹5L – ₹10L, ₹10L – ₹20L, ₹20L – ₹40L, ₹40L – ₹80L, Above ₹80L
- tags: array of strings like ["SUV", "Petrol", "Family"]
- colors: array from: White, Black, Silver, Grey, Red, Blue, Green, Brown, Orange, Yellow, Gold, Maroon, Beige, Purple, Cyan, Pearl White, Midnight Black, Cosmic Blue, Racing Red, Olive Green
- variants: array of {name, price} where price is like "₹8.5L"
- isNewLaunch: true if launched in 2024 or 2025

Return ONLY valid JSON, no markdown, no backticks, no explanation:
{
  "name": "",
  "brand": "",
  "model": "",
  "type": "",
  "price": 0,
  "budgetSlot": "",
  "engine": "",
  "mileage": "",
  "fuel": "",
  "transmission": "",
  "transmissions": [],
  "seats": 5,
  "year": 2024,
  "description": "",
  "tags": [],
  "colors": [],
  "variants": [],
  "isNewLaunch": false,
  "isFeatured": false,
  "range": "",
  "batteryCapacity": "",
  "chargingTime": "",
  "fastCharging": false
}`
        }
      ],
      temperature: 1,
      max_tokens: 1024,
    })

    const text  = completion.choices[0]?.message?.content || ''
    const clean = text.replace(/```json|```/g, '').trim()
    const match = clean.match(/\{[\s\S]*\}/)
    if (!match) throw new Error('No JSON found in response')

    const carData = JSON.parse(match[0])
    res.json({ success: true, data: carData })

  } catch (err) {
    console.error('Groq error:', err)
    res.status(500).json({ error: err.message })
  }
})

router.post('/add-car', async (req, res) => {
  try {
    const car = new Car(req.body)
    await car.save()
    res.status(201).json({ success: true, car })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router