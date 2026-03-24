// import_to_mongodb.js
// Place at: autolab-backend/import_to_mongodb.js
// Run: node import_to_mongodb.js

const path = require('path')
const fs   = require('fs')

// ── Step 1: Check .env exists ─────────────────────────────────────────────
const envPath = path.join(__dirname, '.env')
if (!fs.existsSync(envPath)) {
  console.error('❌ .env file not found in:', __dirname)
  process.exit(1)
}
require('dotenv').config()

// ── Step 2: Check MONGODB_URI ─────────────────────────────────────────────
if (!process.env.MONGODB_URI) {
  console.error('❌ MONGODB_URI not found in .env file')
  process.exit(1)
}
console.log('✅ .env loaded')

// ── Step 3: Check cars_import.json exists ─────────────────────────────────
const jsonPath = path.join(__dirname, 'cars_import.json')
if (!fs.existsSync(jsonPath)) {
  console.error('❌ cars_import.json not found in:', __dirname)
  console.error('   Make sure you copied cars_import.json to your backend folder!')
  process.exit(1)
}
console.log('✅ cars_import.json found')

// ── Step 4: Load dependencies ─────────────────────────────────────────────
const mongoose = require('mongoose')
const Car      = require('./models/Car')

// ── Step 5: Run import ────────────────────────────────────────────────────
const run = async () => {
  try {
    console.log('🔌 Connecting to MongoDB...')
    await mongoose.connect(process.env.MONGODB_URI)
    console.log('✅ MongoDB Connected!')

    const cars = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'))
    console.log(`📦 Found ${cars.length} cars to import`)

    console.log('🗑️  Clearing old cars...')
    await Car.deleteMany({})

    console.log('⬆️  Importing cars...')
    const result = await Car.insertMany(cars, { ordered: false })
    console.log(`✅ Imported ${result.length} cars successfully!`)

    const total  = await Car.countDocuments()
    const suvs   = await Car.countDocuments({ type: 'SUV' })
    const sedans = await Car.countDocuments({ type: 'Sedan' })
    const hatch  = await Car.countDocuments({ type: 'Hatchback' })
    const muv    = await Car.countDocuments({ type: 'MUV' })
    const luxury = await Car.countDocuments({ type: 'Luxury' })

    console.log('\n========= Import Summary =========')
    console.log(`Total Cars : ${total}`)
    console.log(`SUV        : ${suvs}`)
    console.log(`Sedan      : ${sedans}`)
    console.log(`Hatchback  : ${hatch}`)
    console.log(`MUV        : ${muv}`)
    console.log(`Luxury     : ${luxury}`)
    console.log('==================================')
    console.log('🎉 Done! All cars are now in MongoDB.')

  } catch (err) {
    console.error('❌ Error:', err.message)
    if (err.code === 'ENOENT') {
      console.error('   File not found — check paths')
    }
  } finally {
    await mongoose.connection.close()
    console.log('🔌 Connection closed')
  }
}

run()