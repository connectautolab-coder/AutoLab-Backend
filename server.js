const express   = require('express')
const dotenv    = require('dotenv')
const cors      = require('cors')
const connectDB = require('./config/db')

dotenv.config()
connectDB()

const app = express()

app.use(cors())
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

app.use('/api/cars',   require('./routes/cars'))
app.use('/api/posts',  require('./routes/posts'))
app.use('/api/upload', require('./routes/upload'))
app.use('/api/auth',   require('./routes/auth'))

app.get('/', (req, res) => {
  res.json({ message: '🚀 AutoLab Backend Running!' })
})

const PORT = process.env.PORT || 5000
app.listen(PORT, () => {
  console.log(`✅ Server running on port ${PORT}`)
})