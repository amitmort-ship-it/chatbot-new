// server.mjs
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import OpenAI from 'openai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

// Static (no cache during development)
app.use(express.static(path.join(__dirname, 'public'), {
  etag: false, lastModified: false, cacheControl: false
}));

// Health check
app.get('/healthz', (_req, res) => res.json({ ok: true }));

// OpenAI client only if API key exists
const API_KEY = process.env.OPENAI_API_KEY || process.env.OPENAI_KEY || process.env.OPENAI_APIKEY;
const MODEL   = process.env.MODEL || 'gpt-4o-mini';
const client  = API_KEY ? new OpenAI({ apiKey: API_KEY }) : null;

// Chat endpoint — safe even without API key
app.post('/chat', async (req, res) => {
  try {
    const { message = '', history = [], leadOk = false } = req.body || {};

    // Block repayment estimate before lead
    const asksRepayment = /החזר|תשלום\s*חודש|חודשי|כמה\s*אשלם/i.test(message);
    if (asksRepayment && !leadOk) {
      return res.json({
        reply: 'כדי לתת אומדן החזר חודשי מותאם אישית, אשמח לשם פרטי ונייד לחזרה 📞. לאחר השארת פרטים נוכל להמשיך עם הערכה כללית.'
      });
    }

    // No API key? Return basic reply, do not crash
    if (!client) {
      return res.json({
        reply: 'המערכת זמינה. אפשר לשאול על קנייה, מיחזור או איחוד הלוואות. לתיאום שיחה: https://calendly.com/amit-mort/30min'
      });
    }

    const completion = await client.chat.completions.create({
      model: MODEL,
      messages: [
        { role: 'system',
          content: 'אתה צ׳טבוט אדיב בתחום המשכנתאות. קצר וברור בעברית. אל תמסור אומדן החזר לפני שהמשתמש השאיר שם+טלפון.' },
        ...history,
        { role: 'user', content: message }
      ],
      temperature: 0.2
    });

    const reply = completion.choices?.[0]?.message?.content ?? '—';
    res.json({ reply });
  } catch (err) {
    console.error('Chat error:', err);
    res.status(200).json({
      reply: 'הייתה שגיאה בעיבוד הבקשה. אפשר לנסות שוב או לתאם שיחה: https://calendly.com/amit-mort/30min'
    });
  }
});

// SPA fallback
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
