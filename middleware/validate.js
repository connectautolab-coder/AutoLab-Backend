// middleware/validate.js
// Place at: autolab-backend/middleware/validate.js

const Joi = require('joi')

const validate = (schema) => (req, res, next) => {
  const { error, value } = schema.validate(req.body, {
    abortEarly:   false,
    stripUnknown: false,  // keep all fields
    allowUnknown: true,   // allow extra fields from CSV imports
    convert:      true,
  })
  if (error) {
    const messages = error.details.map(d => d.message.replace(/["\']/g, ''))
    return res.status(400).json({ error: 'Validation failed', details: messages })
  }
  next()
}

// ── Car Schema ─────────────────────────────────────────────────────────────
const carSchema = Joi.object({
  name:            Joi.string().min(1).max(200).required(),
  brand:           Joi.string().min(1).max(100).required(),
  model:           Joi.string().max(100).allow('', null),
  variant:         Joi.string().max(200).allow('', null),
  type:            Joi.string().valid('SUV','Hatchback','Sedan','MUV','Luxury','Electric','Pickup','').allow(''),
  price:           Joi.number().min(0).max(500000000).allow(null,''),
  engine:          Joi.string().max(200).allow('',null),
  mileage:         Joi.string().max(100).allow('',null),
  fuel:            Joi.string().valid('Petrol','Diesel','CNG','Electric','Hybrid','LPG','').allow(''),
  transmission:    Joi.string().valid('Manual','Automatic','AMT','CVT','DCT','').allow(''),
  seats:           Joi.number().integer().min(1).max(12).allow(null,''),
  year:            Joi.number().integer().min(1980).max(2030).allow(null),
  rating:          Joi.number().min(0).max(5).allow(null),
  images:          Joi.array().items(Joi.string()).max(20),
  specs:           Joi.object().allow(null),
  tags:            Joi.array().items(Joi.string().max(100)).max(30),
  description:     Joi.string().max(5000).allow('',null),
  isNewLaunch:     Joi.boolean(),
  isFeatured:      Joi.boolean(),
  isMostSearched:  Joi.boolean(),
  mostSearchedTag: Joi.string().allow('',null),
  budgetSlot:      Joi.string().max(50).allow('',null),
  budgetLabel:     Joi.string().max(50).allow('',null),
}).unknown(true)  // allow any extra fields

// ── Post Schema ────────────────────────────────────────────────────────────
const postSchema = Joi.object({
  title:     Joi.string().min(2).max(500).required(),
  content:   Joi.string().min(2).max(100000).required(),
  category:  Joi.string().valid('launch','review','comparison','industry','techtips').required(),
  thumbnail: Joi.string().allow('',null),
  author:    Joi.string().max(100).allow('',null),
  rating:    Joi.number().min(0).max(5).allow(null,''),
  cars:      Joi.array().items(Joi.string().max(200)).max(20),
  tags:      Joi.array().items(Joi.string().max(100)).max(30),
  published: Joi.boolean(),
}).unknown(true)

// ── Auth Schemas ───────────────────────────────────────────────────────────
const registerSchema = Joi.object({
  name:     Joi.string().min(2).max(100).required(),
  email:    Joi.string().email({ tlds:{ allow:false } }).required(),
  password: Joi.string().min(6).max(200).required(),
})

const loginSchema = Joi.object({
  email:    Joi.string().email({ tlds:{ allow:false } }).required(),
  password: Joi.string().min(1).max(200).required(),
})

module.exports = {
  validateCar:      validate(carSchema),
  validatePost:     validate(postSchema),
  validateRegister: validate(registerSchema),
  validateLogin:    validate(loginSchema),
}