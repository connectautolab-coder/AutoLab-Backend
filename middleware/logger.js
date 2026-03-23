// middleware/logger.js
// Place at: autolab-backend/middleware/logger.js
// Morgan (HTTP request logs) + Winston (app logs)

const winston = require('winston')
const morgan  = require('morgan')

// ── Winston Logger ─────────────────────────────────────────────────────────
const logger = winston.createLogger({
  level: process.env.NODE_ENV === 'production' ? 'warn' : 'info',
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    // Console — always on
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(({ timestamp, level, message, ...meta }) => {
          const extra = Object.keys(meta).length ? JSON.stringify(meta) : ''
          return `${timestamp} [${level}]: ${message} ${extra}`
        })
      )
    }),
    // File — errors only
    new winston.transports.File({ filename: 'logs/error.log',   level: 'error' }),
    // File — all logs
    new winston.transports.File({ filename: 'logs/combined.log' }),
  ],
})

// ── Morgan HTTP request logger ─────────────────────────────────────────────
const morganMiddleware = morgan(
  ':remote-addr :method :url :status :res[content-length] - :response-time ms',
  {
    stream: {
      write: (message) => logger.http(message.trim()),
    },
    // Skip health check pings to avoid log spam
    skip: (req) => req.url === '/' && req.method === 'GET',
  }
)

// ── Security event logger — call this from routes ─────────────────────────
const logSecurityEvent = (event, details = {}) => {
  logger.warn(`SECURITY: ${event}`, details)
}

module.exports = { logger, morganMiddleware, logSecurityEvent }