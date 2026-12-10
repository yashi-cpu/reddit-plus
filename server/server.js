import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import cron from 'node-cron';
import routes, { publishDraft } from './routes.js';
import { Draft } from './models.js';

const app = express();
app.use(cors());
app.use(express.json());
app.use((req, _res, next) => { req.userId = req.get('x-user-id') || null; next(); }); // demo auth
app.use('/api', routes);

app.use((err, _req, res, _next) => {
  const status = err.status
    || (['ValidationError', 'CastError'].includes(err.name) ? 400 : err.code === 11000 ? 409 : 500);
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Server error' : err.message });
});

await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/redditplus');
console.log('MongoDB connected');

// scheduler: every minute, publish drafts whose time has come
cron.schedule('* * * * *', async () => {
  const due = await Draft.find({ status: 'scheduled', scheduledAt: { $lte: new Date() } });
  for (const d of due) {
    try { await publishDraft(d); console.log('Published scheduled draft', d._id); }
    catch (e) { d.status = 'failed'; await d.save(); }
  }
});

const port = process.env.PORT || 5000;
app.listen(port, () => console.log(`API running on http://localhost:${port}`));
