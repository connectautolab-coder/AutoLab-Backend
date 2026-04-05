// create_writers.js
// Place at: autolab-backend/create_writers.js
// Run ONCE: node create_writers.js

const path    = require('path')
const fs      = require('fs')
const envPath = path.join(__dirname, '.env')
if (!fs.existsSync(envPath)) { console.error('❌ .env not found'); process.exit(1) }
require('dotenv').config()

const mongoose = require('mongoose')
const bcrypt   = require('bcryptjs')
const User     = require('./models/User')

const WRITERS = [
  { writerId: 'u1', name: 'Writer One',   password: 'u1' },
  { writerId: 'u2', name: 'Writer Two',   password: 'u2' },
  { writerId: 'u3', name: 'Writer Three', password: 'u3' },
]

async function run() {
  await mongoose.connect(process.env.MONGODB_URI)
  console.log('✅ MongoDB Connected')

  for (const w of WRITERS) {
    const exists = await User.findOne({ writerId: w.writerId })
    if (exists) {
      console.log(`⚠️  ${w.writerId} already exists — skipping`)
      continue
    }

    const hashed = await bcrypt.hash(w.password, 12)
    await User.create({
      name:       w.name,
      email:      `${w.writerId}@autolab.in`,
      password:   hashed,
      role:       'writer',
      writerId:   w.writerId,
      isVerified: true,
    })
    console.log(`✅ Created writer: ${w.writerId} / ${w.password}`)
  }

  console.log('\n========= Writers Created =========')
  console.log('u1 / u1')
  console.log('u2 / u2')
  console.log('u3 / u3')
  console.log('===================================')

  await mongoose.connection.close()
  console.log('🔌 Done!')
}

run().catch(err => { console.error('❌', err.message); process.exit(1) })