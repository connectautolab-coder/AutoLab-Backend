require('dotenv').config()
const mongoose = require('mongoose')
const bcrypt   = require('bcryptjs')
const User     = require('./models/User')

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const hash = await bcrypt.hash('AutoLabAdmin2025', 12)
  await User.findOneAndUpdate(
    { email: 'admin@autolab.in' },
    { name:'Admin', email:'admin@autolab.in', password:hash, role:'admin', isVerified:true },
    { upsert: true }
  )
  console.log('✅ Admin user created')
  process.exit()
})