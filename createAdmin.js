// createAdmin.js
// Place at: autolab-backend/createAdmin.js
// Run ONCE: node createAdmin.js

require('dotenv').config()
const mongoose = require('mongoose')
const bcrypt   = require('bcryptjs')
const User     = require('./models/User')

// ⚠️ SAVE THIS PASSWORD BEFORE RUNNING — it cannot be recovered from DB
const ADMIN_PASSWORD = '8qm*fHAVK@6T!GGCve!X'

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const hash = await bcrypt.hash(ADMIN_PASSWORD, 12)

  await User.findOneAndUpdate(
    { email: 'admin@autolab.in' },
    {
      name:       'Admin',
      email:      'admin@autolab.in',
      password:   hash,
      role:       'admin',
      isVerified: true,
    },
    { upsert: true }
  )

  console.log('✅ Admin account updated!')
  console.log('\n========= Admin Credentials =========')
  console.log('Email    : admin@autolab.in')
  console.log('Password : ' + ADMIN_PASSWORD)
  console.log('=====================================')
  console.log('⚠️  Save this password now — it is hashed in DB and cannot be recovered!')

  process.exit()
}).catch(err => {
  console.error('❌ Failed:', err.message)
  process.exit(1)
})