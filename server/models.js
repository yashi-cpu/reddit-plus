import mongoose from 'mongoose';
const { Schema, model } = mongoose;

const ref = (to) => ({ type: Schema.Types.ObjectId, ref: to });
export const KEYS = ['helpful', 'insightful', 'funny', 'needsSource'];
const counts = Object.fromEntries(KEYS.map((k) => [k, { type: Number, default: 0, min: 0 }]));

// mk(name, fields, [[indexFields, indexOptions], ...])
const mk = (name, def, indexes = []) => {
  const s = new Schema(def, { timestamps: true });
  indexes.forEach((i) => s.index(...i));
  return model(name, s);
};

export const User = mk('User', {
  username: { type: String, required: true, unique: true, trim: true },
  email: String,
});

export const Post = mk('Post', {
  author: ref('User'),
  subreddit: { type: String, required: true, lowercase: true, trim: true },
  title: { type: String, required: true, trim: true, maxlength: 300 },
  body: { type: String, default: '' },
  reactionCounts: { ...counts },
  commentCount: { type: Number, default: 0 },
}, [[{ createdAt: -1 }], [{ subreddit: 1, createdAt: -1 }]]);

export const Comment = mk('Comment', {
  post: ref('Post'),
  author: ref('User'),
  body: { type: String, required: true, trim: true },
  reactionCounts: { ...counts },
}, [[{ post: 1, createdAt: 1 }]]);

export const Reaction = mk('Reaction', {
  user: ref('User'),
  targetType: { type: String, enum: ['post', 'comment'], required: true },
  targetId: { type: Schema.Types.ObjectId, required: true },
  type: { type: String, enum: KEYS, required: true },
}, [[{ user: 1, targetType: 1, targetId: 1, type: 1 }, { unique: true }]]);

export const Collection = mk('Collection', {
  owner: ref('User'),
  name: { type: String, required: true, trim: true, maxlength: 60 },
  description: { type: String, default: '', maxlength: 300 },
  color: { type: String, default: '#ea580c' },
  isPrivate: { type: Boolean, default: true },
  items: [{
    post: ref('Post'),
    tags: [String],
    note: { type: String, default: '', maxlength: 500 },
    savedAt: { type: Date, default: Date.now },
  }],
}, [[{ owner: 1, updatedAt: -1 }]]);

export const Draft = mk('Draft', {
  author: ref('User'),
  subreddit: { type: String, default: '', lowercase: true, trim: true },
  title: { type: String, default: '', maxlength: 300 },
  body: { type: String, default: '' },
  status: { type: String, enum: ['draft', 'scheduled', 'published', 'failed'], default: 'draft' },
  scheduledAt: Date,
  publishedPostId: ref('Post'),
}, [[{ author: 1, updatedAt: -1 }], [{ status: 1, scheduledAt: 1 }]]);
