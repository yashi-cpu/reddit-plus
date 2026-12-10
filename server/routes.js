import { Router } from 'express';
import mongoose from 'mongoose';
import { User, Post, Comment, Reaction, Collection, Draft, KEYS } from './models.js';

const r = Router();
const w = (fn) => (req, res, next) => fn(req, res).catch(next);
const fail = (status, error) => { throw Object.assign(new Error(error), { status }); };
const uid = (req) => req.userId || fail(401, 'Missing x-user-id header');
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
const tagList = (t) => [...new Set((Array.isArray(t) ? t : String(t || '').split(','))
  .map((x) => String(x).trim().toLowerCase()).filter(Boolean))].slice(0, 10);

// attach the current user's own reactions ("mine") to each post/comment
async function withMine(docs, type, user) {
  if (!user || !docs.length) return docs.map((d) => ({ ...d, mine: [] }));
  const rs = await Reaction.find({ user, targetType: type, targetId: { $in: docs.map((d) => d._id) } }).lean();
  return docs.map((d) => ({ ...d, mine: rs.filter((x) => String(x.targetId) === String(d._id)).map((x) => x.type) }));
}

/* ---------- users ---------- */
r.get('/users', w(async (_req, res) => res.json(await User.find().sort('username').lean())));

/* ---------- posts & comments ---------- */
r.get('/posts', w(async (req, res) => {
  const page = Math.max(1, +req.query.page || 1);
  const limit = Math.min(50, +req.query.limit || 10);
  const q = req.query.subreddit ? { subreddit: String(req.query.subreddit).toLowerCase() } : {};
  const [posts, total] = await Promise.all([
    Post.find(q).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('author', 'username').lean(),
    Post.countDocuments(q),
  ]);
  res.json({ posts: await withMine(posts, 'post', req.userId), page, pages: Math.ceil(total / limit) || 1 });
}));

r.get('/posts/:id', w(async (req, res) => {
  const post = await Post.findById(req.params.id).populate('author', 'username').lean();
  if (!post) fail(404, 'Post not found');
  const comments = await Comment.find({ post: post._id }).sort({ createdAt: 1 }).populate('author', 'username').lean();
  const [p] = await withMine([post], 'post', req.userId);
  res.json({ post: p, comments: await withMine(comments, 'comment', req.userId) });
}));

r.post('/posts/:id/comments', w(async (req, res) => {
  const author = uid(req);
  const body = String(req.body.body || '').trim();
  if (!body) fail(400, 'Comment cannot be empty');
  const post = await Post.findByIdAndUpdate(req.params.id, { $inc: { commentCount: 1 } });
  if (!post) fail(404, 'Post not found');
  const c = await Comment.create({ post: post._id, author, body });
  res.status(201).json(await c.populate('author', 'username'));
}));

/* ---------- reactions (toggle) ---------- */
r.post('/reactions', w(async (req, res) => {
  const user = uid(req);
  const { targetType, targetId, type } = req.body;
  if (!['post', 'comment'].includes(targetType) || !KEYS.includes(type)) fail(400, 'Invalid reaction');
  const Target = targetType === 'post' ? Post : Comment;
  if (!(await Target.exists({ _id: targetId }))) fail(404, 'Target not found');
  const filter = { user, targetType, targetId, type };
  const removed = await Reaction.findOneAndDelete(filter);
  if (!removed) await Reaction.create(filter);
  const doc = await Target.findByIdAndUpdate(targetId, { $inc: { [`reactionCounts.${type}`]: removed ? -1 : 1 } }, { new: true });
  res.json({ active: !removed, reactionCounts: doc.reactionCounts });
}));

r.get('/reactions/stats/:postId', w(async (req, res) => {
  const rows = await Reaction.aggregate([
    { $match: { targetType: 'post', targetId: new mongoose.Types.ObjectId(req.params.postId) } },
    { $group: { _id: '$type', n: { $sum: 1 } } },
  ]);
  res.json(Object.fromEntries(KEYS.map((k) => [k, rows.find((x) => x._id === k)?.n || 0])));
}));

/* ---------- collections ---------- */
r.post('/collections', w(async (req, res) => {
  const owner = uid(req);
  res.status(201).json(await Collection.create({ owner, ...pick(req.body, ['name', 'description', 'color', 'isPrivate']) }));
}));
r.get('/collections', w(async (req, res) => {
  res.json(await Collection.find({ owner: uid(req) }).sort({ updatedAt: -1 }).lean());
}));
r.get('/collections/:id', w(async (req, res) => {
  const c = await Collection.findOne({ _id: req.params.id, owner: uid(req) })
    .populate('items.post', 'title subreddit createdAt').lean();
  if (!c) fail(404, 'Collection not found');
  res.json(c);
}));
r.put('/collections/:id', w(async (req, res) => {
  const c = await Collection.findOneAndUpdate({ _id: req.params.id, owner: uid(req) },
    pick(req.body, ['name', 'description', 'color', 'isPrivate']), { new: true, runValidators: true });
  if (!c) fail(404, 'Collection not found');
  res.json(c);
}));
r.delete('/collections/:id', w(async (req, res) => {
  if (!(await Collection.findOneAndDelete({ _id: req.params.id, owner: uid(req) }))) fail(404, 'Collection not found');
  res.json({ deleted: true });
}));
r.post('/collections/:id/items', w(async (req, res) => {
  const { postId, tags, note } = req.body;
  if (!postId) fail(400, 'postId is required');
  if (!(await Post.exists({ _id: postId }))) fail(404, 'Post not found');
  const c = await Collection.findOne({ _id: req.params.id, owner: uid(req) });
  if (!c) fail(404, 'Collection not found');
  if (c.items.some((i) => String(i.post) === String(postId))) fail(409, 'Already saved in this collection');
  c.items.push({ post: postId, tags: tagList(tags), note: String(note || '').slice(0, 500) });
  await c.save();
  res.status(201).json(c);
}));
r.patch('/collections/:id/items/:postId', w(async (req, res) => {
  const set = {};
  if (req.body.tags !== undefined) set['items.$.tags'] = tagList(req.body.tags);
  if (req.body.note !== undefined) set['items.$.note'] = String(req.body.note).slice(0, 500);
  const c = await Collection.findOneAndUpdate({ _id: req.params.id, owner: uid(req), 'items.post': req.params.postId }, { $set: set }, { new: true });
  if (!c) fail(404, 'Saved item not found');
  res.json(c);
}));
r.delete('/collections/:id/items/:postId', w(async (req, res) => {
  const c = await Collection.findOneAndUpdate({ _id: req.params.id, owner: uid(req) }, { $pull: { items: { post: req.params.postId } } }, { new: true });
  if (!c) fail(404, 'Collection not found');
  res.json(c);
}));

/* ---------- drafts & scheduler ---------- */
export async function publishDraft(d) {
  const post = await Post.create({ author: d.author, subreddit: d.subreddit, title: d.title, body: d.body });
  d.status = 'published'; d.publishedPostId = post._id; d.scheduledAt = undefined;
  await d.save();
  return post;
}
const ownDraft = async (req) => (await Draft.findOne({ _id: req.params.id, author: uid(req) })) || fail(404, 'Draft not found');
const ready = (d) => { if (!d.title.trim() || !d.subreddit.trim()) fail(400, 'Title and subreddit are required'); };

r.post('/drafts', w(async (req, res) => {
  res.status(201).json(await Draft.create({ author: uid(req), ...pick(req.body, ['title', 'body', 'subreddit']) }));
}));
r.get('/drafts', w(async (req, res) => {
  const q = { author: uid(req), ...(req.query.status ? { status: req.query.status } : {}) };
  res.json(await Draft.find(q).sort({ updatedAt: -1 }).lean());
}));
r.get('/drafts/:id', w(async (req, res) => res.json(await ownDraft(req))));
r.put('/drafts/:id', w(async (req, res) => {
  const d = await ownDraft(req);
  if (d.status === 'published') fail(409, 'Already published');
  d.set(pick(req.body, ['title', 'body', 'subreddit']));
  res.json(await d.save());
}));
r.patch('/drafts/:id/schedule', w(async (req, res) => {
  const d = await ownDraft(req);
  if (d.status === 'published') fail(409, 'Already published');
  if (req.body.scheduledAt) {
    const when = new Date(req.body.scheduledAt);
    if (isNaN(when) || when <= new Date()) fail(400, 'Pick a time in the future');
    ready(d);
    d.status = 'scheduled'; d.scheduledAt = when;
  } else { d.status = 'draft'; d.scheduledAt = undefined; }
  res.json(await d.save());
}));
r.post('/drafts/:id/publish', w(async (req, res) => {
  const d = await ownDraft(req);
  if (d.status === 'published') fail(409, 'Already published');
  ready(d);
  res.status(201).json({ post: await publishDraft(d) });
}));
r.delete('/drafts/:id', w(async (req, res) => {
  if (!(await Draft.findOneAndDelete({ _id: req.params.id, author: uid(req) }))) fail(404, 'Draft not found');
  res.json({ deleted: true });
}));

export default r;
