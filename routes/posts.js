const express = require('express')
const router  = express.Router()
const Post    = require('../models/Post')

// GET all posts
router.get('/', async (req, res) => {
  try {
    const { category, limit = 10 } = req.query
    let query = { published: true }
    if (category) query.category = category
    const posts = await Post.find(query)
      .sort({ createdAt: -1 })
      .limit(Number(limit))
    res.json(posts)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET single post
router.get('/:id', async (req, res) => {
  try {
    const post = await Post.findById(req.params.id)
    if (!post) return res.status(404).json({ error: 'Post not found' })
    post.views += 1
    await post.save()
    res.json(post)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST create post
router.post('/', async (req, res) => {
  try {
    const post = new Post(req.body)
    await post.save()
    res.status(201).json(post)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// PUT update post
router.put('/:id', async (req, res) => {
  try {
    const post = await Post.findByIdAndUpdate(
      req.params.id, req.body, { new: true }
    )
    res.json(post)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// DELETE post
router.delete('/:id', async (req, res) => {
  try {
    await Post.findByIdAndDelete(req.params.id)
    res.json({ message: 'Post deleted' })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router