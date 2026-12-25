
```javascript
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { systemPrompt, userPrompt, temperature = 0.75 } = req.body || {};
  if (!systemPrompt || !userPrompt) {
    return res.status(400).json({ error: 'Missing prompt' });
  }

  // 1. Try Gemini first (if GEMINI_API_KEY is set in Vercel Environment Variables)
  if (process.env.GEMINI_API_KEY) {
    const geminiModels = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
    for (const model of geminiModels) {
      try {
        const r = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${process.env.GEMINI_API_KEY}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
              generationConfig: { temperature, maxOutputTokens: 2048 }
            })
          }
        );
        if (r.ok) {
          const data = await r.json();
          const parts = data.candidates?.[0]?.content?.parts || [];
          const text = parts
            .filter(p => !p.thought && typeof p.text === 'string')
            .map(p => p.text)
            .join('')
            .trim();
          if (text) return res.status(200).json({ text, provider: 'gemini' });
        }
      } catch (e) {
        // Try next Gemini model / fallback provider silently
      }
    }
  }

  // 2. Silent failover to Groq (if GROQ_API_KEY is set in Vercel Environment Variables)
  if (process.env.GROQ_API_KEY) {
    try {
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.GROQ_API_KEY}`
        },
        body: JSON.stringify({
          model: 'openai/gpt-oss-120b',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ],
          temperature,
          max_tokens: 900
        })
      });
      if (r.ok) {
        const data = await r.json();
        const text = data.choices?.[0]?.message?.content?.trim();
        if (text) return res.status(200).json({ text, provider: 'groq' });
      }
    } catch (e) {
      // Fall through to 503
    }
  }

  return res.status(503).json({ error: 'All free providers are temporarily busy' });
}
```
