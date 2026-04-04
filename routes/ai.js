// routes/ai.js
// Place at: autolab-backend/routes/ai.js

const express = require('express')
const router  = express.Router()

// ── POST /api/ai/chat ─────────────────────────────────────────────────────
router.post('/chat', async (req, res) => {
  try {
    const { messages } = req.body

    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: 'messages array is required' })
    }

    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) {
      return res.status(500).json({ error: 'OpenAI API key not configured' })
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        max_tokens: 1024,
        messages: [
          {
            role: 'system',
            content: `You are AutoLab Expert AI, a friendly and knowledgeable car advisor for AutoLab India — India's premier car discovery platform.
You specialize in:
- Indian car market knowledge (prices, models, specs)
- Car comparisons and recommendations
- EV and fuel type advice
- Maintenance tips
- Safety ratings (Global NCAP)
- Budget-based recommendations in Indian Rupees (₹ Lakhs)

Keep responses concise and helpful. Use bullet points and **bold text** for key info.
Always mention prices in Indian Rupees (₹ Lakhs).
Be conversational and friendly. End with a follow-up question when relevant.`,
          },
          ...messages,
        ],
      }),
    })

    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      console.error('OpenAI error:', err)
      return res.status(response.status).json({ error: err.error?.message || 'OpenAI API error' })
    }

    const data = await response.json()
    const content = data.choices?.[0]?.message?.content || ''
    res.json({ content })

  } catch (err) {
    console.error('AI route error:', err.message)
    res.status(500).json({ error: err.message })
  }
})

module.exports = router