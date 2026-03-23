// middleware/validate.js
// Place at: autolab-backend/middleware/validate.js

const Joi = require('joi')

const validate = (schema) => (req, res, next) => {
  const { error, value } = schema.validate(req.body, {
    abortEarly:   false,
    stripUnknown: true,    // removes unknown fields — prevents mass assignment
    convert:      true,
  })
  if (error) {
    const messages = error.details.map(d => d.message.replace(/["\']/g, ''))
    return res.status(400).json({ error: 'Validation failed', details: messages })
  }
  req.body = value  // use cleaned/stripped version
  next()
}

// ── Car ────────────────────────────────────────────────────────────────────
const carSchema = Joi.object({
  name:            Joi.string().min(2).max(100).required(),
  brand:           Joi.string().min(2).max(60).required(),
  type:            Joi.string().valid('SUV','Hatchback','Sedan','MUV','Luxury','Electric','Pickup').allow(''),
  price:           Joi.number().min(0).max(100000000),
  engine:          Joi.string().max(100).allow('', null),
  mileage:         Joi.string().max(50).allow('', null),
  fuel:            Joi.string().valid('Petrol','Diesel','CNG','Electric','Hybrid','LPG').allow(''),
  transmission:    Joi.string().valid('Manual','Automatic','AMT','CVT','DCT').allow(''),
  seats:           Joi.number().integer().min(2).max(9),
  year:            Joi.number().integer().min(1990).max(2030),
  rating:          Joi.number().min(0).max(5),
  images:          Joi.array().items(Joi.string().uri()).max(10),
  specs:           Joi.object(),
  tags:            Joi.array().items(Joi.string().max(50)).max(20),
  isNewLaunch:     Joi.boolean(),
  isFeatured:      Joi.boolean(),
  isMostSearched:  Joi.boolean(),
  mostSearchedTag: Joi.string().valid('SUV','Hatchback','Sedan','MUV','Luxury').allow(''),
  budgetLabel:     Joi.string().max(50).allow('', null),
  budgetSlot:      Joi.string().max(50).allow('', null),
})

// ── Post ───────────────────────────────────────────────────────────────────
const postSchema = Joi.object({
  title:     Joi.string().min(5).max(200).required(),
  content:   Joi.string().min(10).max(50000).required(),
  category:  Joi.string().valid('launch','review','comparison','industry','techtips').required(),
  thumbnail: Joi.string().uri().allow('', null),
  author:    Joi.string().max(100).allow('', null),
  rating:    Joi.number().min(0).max(5).allow(null),
  cars:      Joi.array().items(Joi.string().max(100)).max(10),
  tags:      Joi.array().items(Joi.string().max(50)).max(20),
  published: Joi.boolean(),
})

// ── Auth ───────────────────────────────────────────────────────────────────
const registerSchema = Joi.object({
  name:     Joi.string().min(2).max(60).required(),
  email:    Joi.string().email({ tlds: { allow: false } }).required(),
  password: Joi.string().min(6).max(100)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .message('Password must have uppercase, lowercase and a number')
    .required(),
})

const loginSchema = Joi.object({
  email:    Joi.string().email({ tlds: { allow: false } }).required(),
  password: Joi.string().min(1).max(100).required(),
})

module.exports = {
  validateCar:      validate(carSchema),
  validatePost:     validate(postSchema),
  validateRegister: validate(registerSchema),
  validateLogin:    validate(loginSchema),
}