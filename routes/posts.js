// routes/posts.js
// Place at: autolab-backend/routes/posts.js

const express = require("express");
const router = express.Router();
const Post = require("../models/Post");
const User = require("../models/User");
const { protect, adminOnly } = require("../middleware/auth");
const { writeLimiter } = require("../middleware/rateLimiter");

const CATEGORIES = ["launch", "review", "comparison", "industry", "techtips"];

// ── Writer session middleware (no JWT — just session writerId) ─────────────
function writerSession(req, res, next) {
  const writerId = req.headers["x-writer-id"];
  const writerPass = req.headers["x-writer-pass"];
  if (!writerId || !writerPass) {
    return res.status(401).json({ error: "Writer credentials required" });
  }
  req.writerId = writerId;
  req.writerPass = writerPass;
  next();
}

// ── Verify writer credentials against DB ──────────────────────────────────
async function verifyWriter(writerId, writerPass) {
  const bcrypt = require("bcryptjs");
  const writer = await User.findOne({ writerId, role: "writer" });
  if (!writer) return null;
  const match = await bcrypt.compare(writerPass, writer.password);
  return match ? writer : null;
}

// ════════════════════════════════════════════════════════════════════════════
// WRITER ROUTES — must be BEFORE /:id routes
// ════════════════════════════════════════════════════════════════════════════

// ── POST writer login ─────────────────────────────────────────────────────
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
      writer: {
        id: writer._id,
        writerId: writer.writerId,
        name: writer.name,
        postCount: writer.postCount,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET writer's own posts ────────────────────────────────────────────────
router.get("/writer/my-posts", writerSession, async (req, res) => {
  try {
    const writer = await verifyWriter(req.writerId, req.writerPass);
    if (!writer) return res.status(401).json({ error: "Invalid credentials" });

    const posts = await Post.find({ writerId: req.writerId }).sort({
      createdAt: -1,
    });
    res.json({ posts, total: posts.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST writer creates a post ────────────────────────────────────────────
router.post("/writer/create", writeLimiter, writerSession, async (req, res) => {
  try {
    const writer = await verifyWriter(req.writerId, req.writerPass);
    if (!writer) return res.status(401).json({ error: "Invalid credentials" });

    const {
      title,
      content,
      category,
      images,
      thumbnail,
      price,
      cars,
      tags,
      rating,
      submit,
    } = req.body;

    if (!title?.trim())
      return res.status(400).json({ error: "Title is required" });
    if (!content?.trim())
      return res.status(400).json({ error: "Content is required" });
    if (!category || !CATEGORIES.includes(category))
      return res.status(400).json({ error: "Valid category is required" });
    if (!images || images.length === 0)
      return res.status(400).json({ error: "At least one image is required" });
    if (images.length > 10)
      return res.status(400).json({ error: "Maximum 10 images allowed" });

    const post = new Post({
      title: title.trim(),
      content: content.trim(),
      category,
      images: images || [],
      thumbnail: thumbnail || images?.[0] || "",
      price: price || "",
      cars: cars || [],
      tags: tags || [],
      rating,
      writerId: writer.writerId,
      writerName: writer.name,
      author: writer.name,
      status: submit ? "pending" : "draft",
      published: false,
    });

    await post.save();
    await User.findByIdAndUpdate(writer._id, { $inc: { postCount: 1 } });

    res.status(201).json(post);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── PUT writer edits own post ─────────────────────────────────────────────
router.put("/writer/:id", writeLimiter, writerSession, async (req, res) => {
  try {
    const writer = await verifyWriter(req.writerId, req.writerPass);
    if (!writer) return res.status(401).json({ error: "Invalid credentials" });

    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: "Invalid post ID" });

    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ error: "Post not found" });

    if (post.writerId !== req.writerId)
      return res
        .status(403)
        .json({ error: "You can only edit your own posts" });

    if (!["draft", "rejected"].includes(post.status))
      return res
        .status(403)
        .json({ error: "Cannot edit a post that is pending or approved" });

    const {
      title,
      content,
      category,
      images,
      thumbnail,
      price,
      cars,
      tags,
      rating,
      submit,
    } = req.body;

    if (images && images.length > 10)
      return res.status(400).json({ error: "Maximum 10 images allowed" });

    Object.assign(post, {
      title: title?.trim() || post.title,
      content: content?.trim() || post.content,
      category: category || post.category,
      images: images || post.images,
      thumbnail: thumbnail || images?.[0] || post.thumbnail,
      price: price ?? post.price,
      cars: cars || post.cars,
      tags: tags || post.tags,
      rating: rating ?? post.rating,
      status: submit ? "pending" : "draft",
      rejectionReason: "",
    });

    await post.save();
    res.json(post);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST writer submits draft for approval ────────────────────────────────
router.post(
  "/writer/:id/submit",
  writeLimiter,
  writerSession,
  async (req, res) => {
    try {
      const writer = await verifyWriter(req.writerId, req.writerPass);
      if (!writer)
        return res.status(401).json({ error: "Invalid credentials" });

      const post = await Post.findById(req.params.id);
      if (!post) return res.status(404).json({ error: "Post not found" });
      if (post.writerId !== req.writerId)
        return res.status(403).json({ error: "Not your post" });
      if (!["draft", "rejected"].includes(post.status))
        return res
          .status(400)
          .json({ error: "Post already submitted or approved" });

      post.status = "pending";
      await post.save();
      res.json({ message: "Post submitted for approval", post });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  },
);

// ════════════════════════════════════════════════════════════════════════════
// ADMIN ROUTES — must be BEFORE /:id routes
// ════════════════════════════════════════════════════════════════════════════

// ── GET admin writer stats ────────────────────────────────────────────────
router.get("/admin/writer-stats", protect, adminOnly, async (req, res) => {
  try {
    const writers = await User.find({ role: "writer" }).select(
      "name writerId postCount createdAt",
    );

    const stats = await Promise.all(
      writers.map(async (w) => {
        const [total, pending, approved, rejected, draft] = await Promise.all([
          Post.countDocuments({ writerId: w.writerId }),
          Post.countDocuments({ writerId: w.writerId, status: "pending" }),
          Post.countDocuments({ writerId: w.writerId, status: "approved" }),
          Post.countDocuments({ writerId: w.writerId, status: "rejected" }),
          Post.countDocuments({ writerId: w.writerId, status: "draft" }),
        ]);
        return {
          writerId: w.writerId,
          name: w.name,
          total,
          pending,
          approved,
          rejected,
          draft,
          joinedAt: w.createdAt,
        };
      }),
    );

    res.json({ stats });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST admin approves a post ────────────────────────────────────────────
router.post(
  "/:id/approve",
  writeLimiter,
  protect,
  adminOnly,
  async (req, res) => {
    try {
      if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
        return res.status(400).json({ error: "Invalid post ID" });

      const post = await Post.findByIdAndUpdate(
        req.params.id,
        { status: "approved", published: true, rejectionReason: "" },
        { new: true },
      );
      if (!post) return res.status(404).json({ error: "Post not found" });
      res.json({ message: "Post approved and published", post });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  },
);

// ── POST admin rejects a post ─────────────────────────────────────────────
router.post(
  "/:id/reject",
  writeLimiter,
  protect,
  adminOnly,
  async (req, res) => {
    try {
      if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
        return res.status(400).json({ error: "Invalid post ID" });

      const { reason } = req.body;
      const post = await Post.findByIdAndUpdate(
        req.params.id,
        { status: "rejected", published: false, rejectionReason: reason || "" },
        { new: true },
      );
      if (!post) return res.status(404).json({ error: "Post not found" });
      res.json({ message: "Post rejected", post });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  },
);

// ════════════════════════════════════════════════════════════════════════════
// PUBLIC ROUTES
// ════════════════════════════════════════════════════════════════════════════

// ── GET all published posts ───────────────────────────────────────────────
router.get("/", async (req, res) => {
  try {
    const { category, limit = 10, page = 1, all, status } = req.query;

    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);
    const safePage = Math.max(Number(page) || 1, 1);

    let query = { published: true, status: "approved" };

    if (all === "true") {
      delete query.published;
      delete query.status;
    }

    if (
      status &&
      ["draft", "pending", "approved", "rejected"].includes(status)
    ) {
      query.status = status;
      delete query.published;
    }

    if (category && CATEGORIES.includes(category)) query.category = category;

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

// ── POST admin creates post directly ──────────────────────────────────────
router.post("/", writeLimiter, protect, adminOnly, async (req, res) => {
  try {
    const post = new Post({
      ...req.body,
      status: "approved",
      published: true,
    });
    await post.save();
    res.status(201).json(post);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET single post — MUST be last GET route ──────────────────────────────
router.get("/:id", async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: "Invalid post ID" });
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ error: "Post not found" });
    post.views += 1;
    await post.save();
    res.json(post);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── PUT admin updates any post ────────────────────────────────────────────
router.put("/:id", writeLimiter, protect, adminOnly, async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id))
      return res.status(400).json({ error: "Invalid post ID" });
    const post = await Post.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
    });
    if (!post) return res.status(404).json({ error: "Post not found" });
    res.json(post);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE post (admin only) ───────────────────────────────────────────────
router.delete("/:id", writeLimiter, protect, adminOnly, async (req, res) => {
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
