// routes/posts.js
const express = require("express");
const router  = express.Router();
const Post    = require("../models/Post");
const User    = require("../models/User");
const Writer  = require("../models/Writer"); // ✅ ADDED
const jwt     = require("jsonwebtoken");

const VALID_CATEGORIES = ["launch", "review", "comparison", "industry", "techtips"];
const VALID_STATUSES   = ["draft", "pending", "approved", "rejected"];

function inlineProtect(req, res, next) {
  try {
    const header = req.headers.authorization
    if (!header || !header.startsWith('Bearer '))
      return res.status(401).json({ error: 'No token — access denied' })
    const token = header.split(' ')[1]
    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'autolab-india',
    })
    req.user = decoded
    next()
  } catch (err) {
    if (err.name === 'TokenExpiredError')
      return res.status(401).json({ error: 'Token expired', code: 'TOKEN_EXPIRED' })
    return res.status(401).json({ error: 'Invalid token' })
  }
}

function inlineAdminOnly(req, res, next) {
  if (!req.user || req.user.role !== 'admin')
    return res.status(403).json({ error: 'Admin access only' })
  next()
}

function writerSession(req, res, next) {
  const writerId   = req.headers["x-writer-id"];
  const writerPass = req.headers["x-writer-pass"];
  if (!writerId || !writerPass)
    return res.status(401).json({ error: "Writer credentials required" });
  req.writerId   = writerId;
  req.writerPass = writerPass;
  next();
}

// ✅ FIXED: now queries Writer model, not User model
async function verifyWriter(writerId, writerPass) {
  const bcrypt = require("bcryptjs");
  const writer = await Writer.findOne({ writerId });
  if (!writer) return null;
  const match = await bcrypt.compare(writerPass, writer.password);
  return match ? writer : null;
}

// ── WRITER ROUTES ─────────────────────────────────────────────────────────

router.post("/writer/login", async (req, res) => {
  try {
    const { writerId, password } = req.body;
    if (!writerId || !password)
      return res.status(400).json({ error: "Writer ID and password required" });
    const writer = await verifyWriter(writerId, password);
    if (!writer)
      return res.status(401).json({ error: "Invalid writer ID or password" });
    res.json({
      success: true,
      writer: { id: writer._id, writerId: writer.writerId, name: writer.name, postCount: writer.postCount },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/writer/my-posts", writerSession, async (req, res) => {
  try {
    const writer = await verifyWriter(req.writerId, req.writerPass);
    if (!writer) return res.status(401).json({ error: "Invalid credentials" });
    const posts = await Post.find({ writerId: req.writerId }).sort({ createdAt: -1 });
    res.json({ posts, total: posts.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/writer/create", writerSession, async (req, res) => {
  try {
    const writer = await verifyWriter(req.writerId, req.writerPass);
    if (!writer) return res.status(401).json({ error: "Invalid credentials" });
    const { title, content, category, images, thumbnail, price, cars, tags, rating, submit } = req.body;
    if (!title?.trim())   return res.status(400).json({ error: "Title is required" });
    if (!content?.trim()) return res.status(400).json({ error: "Content is required" });
    if (!category || !VALID_CATEGORIES.includes(category))
      return res.status(400).json({ error: "Valid category is required" });
    if (!images || images.length === 0)
      return res.status(400).json({ error: "At least one image is required" });
    const post = new Post({
      title: title.trim(), content: content.trim(), category, images,
      thumbnail: thumbnail || images[0] || "", price: price || "",
      cars: cars || [], tags: tags || [], rating,
      writerId: writer.writerId, writerName: writer.name, author: writer.name,
      status: submit ? "pending" : "draft", published: false,
      updatedAt: new Date(),
    });
    await post.save();
    await Writer.findByIdAndUpdate(writer._id, { $inc: { postCount: 1 } }); // ✅ update Writer, not User
    res.status(201).json(post);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put("/writer/:id", writerSession, async (req, res) => {
  try {
    const writer = await verifyWriter(req.writerId, req.writerPass);
    if (!writer) return res.status(401).json({ error: "Invalid credentials" });
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: "Invalid post ID" });
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ error: "Post not found" });
    if (post.writerId !== req.writerId)
      return res.status(403).json({ error: "You can only edit your own posts" });
    if (!["draft", "rejected"].includes(post.status))
      return res.status(403).json({ error: "Cannot edit a post that is pending or approved" });
    const { title, content, category, images, thumbnail, price, cars, tags, rating, submit } = req.body;
    Object.assign(post, {
      title: title?.trim() || post.title, content: content?.trim() || post.content,
      category: category || post.category, images: images || post.images,
      thumbnail: thumbnail || images?.[0] || post.thumbnail,
      price: price ?? post.price, cars: cars || post.cars, tags: tags || post.tags,
      rating: rating ?? post.rating, status: submit ? "pending" : "draft",
      rejectionReason: "", updatedAt: new Date(),
    });
    await post.save();
    res.json(post);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/writer/:id/submit", writerSession, async (req, res) => {
  try {
    const writer = await verifyWriter(req.writerId, req.writerPass);
    if (!writer) return res.status(401).json({ error: "Invalid credentials" });
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ error: "Post not found" });
    if (post.writerId !== req.writerId) return res.status(403).json({ error: "Not your post" });
    if (!["draft", "rejected"].includes(post.status))
      return res.status(400).json({ error: "Post already submitted or approved" });
    post.status = "pending";
    post.updatedAt = new Date();
    await post.save();
    res.json({ message: "Post submitted for approval", post });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── ADMIN ROUTES ──────────────────────────────────────────────────────────

router.get("/admin/writer-stats", inlineProtect, inlineAdminOnly, async (req, res) => {
  try {
    const writers = await Writer.find().select("name writerId postCount createdAt"); // ✅ Writer model
    const stats = await Promise.all(
      writers.map(async (w) => {
        const [total, pending, approved, rejected, draft] = await Promise.all([
          Post.countDocuments({ writerId: w.writerId }),
          Post.countDocuments({ writerId: w.writerId, status: "pending" }),
          Post.countDocuments({ writerId: w.writerId, status: "approved" }),
          Post.countDocuments({ writerId: w.writerId, status: "rejected" }),
          Post.countDocuments({ writerId: w.writerId, status: "draft" }),
        ]);
        return { writerId: w.writerId, name: w.name, total, pending, approved, rejected, draft, joinedAt: w.createdAt };
      })
    );
    res.json({ stats });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/:id/approve", inlineProtect, inlineAdminOnly, async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: "Invalid post ID" });
    const post = await Post.findByIdAndUpdate(
      req.params.id,
      { status: "approved", published: true, rejectionReason: "", updatedAt: new Date() },
      { new: true }
    );
    if (!post) return res.status(404).json({ error: "Post not found" });
    res.json({ message: "Post approved and published", post });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/:id/reject", inlineProtect, inlineAdminOnly, async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: "Invalid post ID" });
    const { reason } = req.body;
    const post = await Post.findByIdAndUpdate(
      req.params.id,
      { status: "rejected", published: false, rejectionReason: reason || "", updatedAt: new Date() },
      { new: true }
    );
    if (!post) return res.status(404).json({ error: "Post not found" });
    res.json({ message: "Post rejected", post });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── PUBLIC ROUTES ─────────────────────────────────────────────────────────

router.get("/", async (req, res) => {
  try {
    const { category, limit = 10, page = 1, all, status } = req.query;
    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);
    const safePage  = Math.max(Number(page) || 1, 1);
    let query = { published: true, status: "approved" };
    if (all === "true") { delete query.published; delete query.status; }
    if (status && VALID_STATUSES.includes(status)) { query.status = status; delete query.published; }
    if (category && VALID_CATEGORIES.includes(category)) query.category = category;
    const skip = (safePage - 1) * safeLimit;
    const [posts, total] = await Promise.all([
      Post.find(query).sort({ createdAt: -1 }).skip(skip).limit(safeLimit),
      Post.countDocuments(query),
    ]);
    res.json({ posts, total, page: safePage, limit: safeLimit });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── ADMIN CREATE POST ─────────────────────────────────────────────────────
router.post("/", inlineProtect, inlineAdminOnly, async (req, res) => {
  try {
    const { title, content, category, images, thumbnail, author, rating, cars, tags } = req.body;
    if (!title?.trim())   return res.status(400).json({ error: "Title is required" });
    if (!content?.trim()) return res.status(400).json({ error: "Content is required" });
    if (!category || !VALID_CATEGORIES.includes(category))
      return res.status(400).json({ error: "Valid category is required" });
    if (!images || images.length === 0)
      return res.status(400).json({ error: "At least one image is required" });
    const post = await Post.create({
      title:     title.trim(),
      content:   content.trim(),
      category,
      images,
      thumbnail: thumbnail || images[0] || "",
      author:    author || "AutoLab Team",
      rating:    rating || undefined,
      cars:      cars  || [],
      tags:      tags  || [],
      status:    "approved",
      published: true,
      updatedAt: new Date(),
    });
    res.status(201).json(post);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: "Invalid post ID" });
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ error: "Post not found" });
    await Post.findByIdAndUpdate(req.params.id, { $inc: { views: 1 } });
    res.json(post);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put("/:id", inlineProtect, inlineAdminOnly, async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: "Invalid post ID" });
    const post = await Post.findByIdAndUpdate(
      req.params.id,
      { ...req.body, updatedAt: new Date() },
      { new: true, runValidators: true }
    );
    if (!post) return res.status(404).json({ error: "Post not found" });
    res.json(post);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id", inlineProtect, inlineAdminOnly, async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: "Invalid post ID" });
    const post = await Post.findByIdAndDelete(req.params.id);
    if (!post) return res.status(404).json({ error: "Post not found" });
    res.json({ message: "Post deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;