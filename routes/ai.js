// routes/ai.js
const express = require('express')
const router  = express.Router()
const Groq    = require('groq-sdk')

let groq
const getGroq = () => {
  if (!groq) groq = new Groq({ apiKey: process.env.GROQ_API_KEY })
  return groq
}

// ── POST /api/ai/chat ─────────────────────────────────────────────────────
router.post('/chat', async (req, res) => {
  try {
    const { messages } = req.body

    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: 'messages array is required' })
    }

    const completion = await getGroq().chat.completions.create({
      model: 'llama-3.3-70b-versatile',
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
    })

    const content = completion.choices?.[0]?.message?.content || ''
    res.json({ content })

  } catch (err) {
    console.error('AI route error:', err.message)
    res.status(500).json({ error: err.message })
  }
})

module.exports = router