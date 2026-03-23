// routes/posts.js  (SECURE VERSION)
// Place at: autolab-backend/routes/posts.js

const express  = require('express')
const router   = express.Router()
const Post     = require('../models/Post')
const { protect, adminOnly } = require('../middleware/auth')
const { validatePost }       = require('../middleware/validate')
const { writeLimiter }       = require('../middleware/rateLimiter')

const CATEGORIES = ['launch','review','comparison','industry','techtips']

// ── GET all posts (public) ─────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const { category, limit = 10, page = 1, all } = req.query

    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 100)
    const safePage  = Math.max(Number(page) || 1, 1)

    let query = { published: true }
    if (all === 'true') delete query.published  // admin fetches all
    if (category && CATEGORIES.includes(category)) query.category = category

    const skip = (safePage - 1) * safeLimit
    const [posts, total] = await Promise.all([
      Post.find(query).sort({ createdAt: -1 }).skip(skip).limit(safeLimit),
      Post.countDocuments(query),
    ])

    res.json({ posts, total, page: safePage, limit: safeLimit })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET single post (public) ───────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: 'Invalid post ID' })
    const post = await Post.findById(req.params.id)
    if (!post) return res.status(404).json({ error: 'Post not found' })
    post.views += 1
    await post.save()
    res.json(post)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST create post (admin only) ──────────────────────────────────────────
router.post('/', writeLimiter, protect, adminOnly, validatePost, async (req, res) => {
  try {
    const post = new Post(req.body)
    await post.save()
    res.status(201).json(post)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── PUT update post (admin only) ───────────────────────────────────────────
router.put('/:id', writeLimiter, protect, adminOnly, validatePost, async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: 'Invalid post ID' })
    const post = await Post.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true })
    if (!post) return res.status(404).json({ error: 'Post not found' })
    res.json(post)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── DELETE post (admin only) ───────────────────────────────────────────────
router.delete('/:id', writeLimiter, protect, adminOnly, async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: 'Invalid post ID' })
    const post = await Post.findByIdAndDelete(req.params.id)
    if (!post) return res.status(404).json({ error: 'Post not found' })
    res.json({ message: 'Post deleted' })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router