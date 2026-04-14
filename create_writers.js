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
  { writerId: 'writer1', name: 'Writer One',   password: 'jiBcA%ARsyhzi8tc' },
  { writerId: 'writer2', name: 'Writer Two',   password: 'veN4kVd*aHfX9c9e' },
  { writerId: 'writer3', name: 'Writer Three', password: '--i@v6%MYMCUL$hC' },
]

async function run() {
  await mongoose.connect(process.env.MONGODB_URI)
  console.log('✅ MongoDB Connected')

  for (const w of WRITERS) {
    // Remove old weak account if exists (u1, u2, u3)
    const oldId = `u${w.writerId.replace('writer', '')}`
    await User.deleteOne({ writerId: oldId })
    if (oldId !== w.writerId) console.log(`🗑️  Removed old account: ${oldId}`)

    // Remove if already exists with new ID (so we can re-run safely)
    await User.deleteOne({ writerId: w.writerId })

    const hashed = await bcrypt.hash(w.password, 12)
    await User.create({
      name:       w.name,
      email:      `${w.writerId}@autolab.in`,
      password:   hashed,
      role:       'writer',
      writerId:   w.writerId,
      isVerified: true,
    })
    console.log(`✅ Created: ${w.writerId}`)
  }

  console.log('\n========= Writer Credentials =========')
  console.log('ID       | Password')
  console.log('---------|------------------')
  for (const w of WRITERS) {
    console.log(`${w.writerId.padEnd(9)}| ${w.password}`)
  }
  console.log('======================================')
  console.log('⚠️  Save these passwords — they are hashed in DB and cannot be recovered!')

  await mongoose.connection.close()
  console.log('🔌 Done!')
}

run().catch(err => { console.error('❌', err.message); process.exit(1) })