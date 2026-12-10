import 'dotenv/config';
import mongoose from 'mongoose';
import { User, Post, Comment, Reaction, Collection, Draft } from './models.js';

await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/redditplus');
await Promise.all([User, Post, Comment, Reaction, Collection, Draft].map((m) => m.deleteMany({})));

const users = await User.insertMany(['alice', 'bob', 'charlie'].map((u) => ({ username: u, email: `${u}@example.com` })));
const data = [
  ['webdev', 'Why does my useEffect run twice?', 'In React 18 StrictMode, effects run twice in development on purpose to surface bugs.'],
  ['science', 'New study links sleep to memory consolidation', 'Researchers found that deep sleep plays a major role in turning short-term memories into long-term ones.'],
  ['askreddit', 'What small habit improved your life the most?', 'Mine was a 10 minute walk after lunch. Curious what everyone else has.'],
  ['learnprogramming', 'How I learned Node.js in 30 days', 'Build small projects, read the docs, and ship something every week.'],
  ['gaming', 'Hidden details in older RPGs you may have missed', 'Many classic RPGs hid lore in item descriptions and NPC dialogue.'],
  ['mongodb', 'Embed or reference? A simple rule of thumb', 'Embed data that is read together and stays small, reference data that grows without bound.'],
  ['personalfinance', 'Beginner guide to an emergency fund', 'Aim for three to six months of expenses in a boring savings account.'],
  ['cooking', 'One pan pasta that actually works', 'Cook the pasta in the sauce itself, the starch makes it silky.'],
].map(([subreddit, title, body], i) => ({ author: users[i % 3]._id, subreddit, title, body, createdAt: new Date(Date.now() - i * 3600e3) }));
const posts = await Post.insertMany(data);

await Comment.insertMany([
  { post: posts[0]._id, author: users[1]._id, body: 'Yes, it is StrictMode. Production builds only run it once.' },
  { post: posts[0]._id, author: users[2]._id, body: 'Add a cleanup function and the double run stops being a problem.' },
  { post: posts[5]._id, author: users[0]._id, body: 'Great rule. I would add: reference when you need to query the child alone.' },
]);
await Post.updateOne({ _id: posts[0]._id }, { commentCount: 2 });
await Post.updateOne({ _id: posts[5]._id }, { commentCount: 1 });

console.log('Seeded 3 users (alice, bob, charlie), 8 posts. Done.');
await mongoose.disconnect();
