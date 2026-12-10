import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { useFetch } from './api';

/* ---------- shared styles ---------- */
export const btn = 'rounded-full bg-orange-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50';
export const ghost = 'rounded-full border bg-white px-3 py-1 text-sm hover:bg-gray-100 disabled:opacity-50';
export const input = 'w-full rounded-lg border bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-orange-500';
export const card = 'rounded-xl border bg-white p-4 shadow-sm';
export const when = (d) => new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

/* ---------- global context: current user + toast ---------- */
const Ctx = createContext();
export const useApp = () => useContext(Ctx);

export const Loader = () => <p role="status" className="p-6 text-gray-500">Loading…</p>;
export const ErrorBox = ({ msg }) => <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{msg}</p>;

export function AppProvider({ children }) {
  const [users, setUsers] = useState([]);
  const [user, setUser] = useState(null);
  const [toast, setToast] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    api.get('/users').then(({ data }) => {
      const cur = data.find((u) => u._id === localStorage.getItem('uid')) || data[0];
      if (!cur) return setErr('No users found. Run "npm run seed" first.');
      localStorage.setItem('uid', cur._id);
      setUsers(data); setUser(cur);
    }).catch((e) => setErr(`Cannot reach the API (${e.message}). Is the server running?`));
  }, []);

  const notify = useCallback((msg, kind = 'success') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 3000);
  }, []);
  const switchUser = (id) => { localStorage.setItem('uid', id); setUser(users.find((u) => u._id === id)); };

  if (err) return <div className="p-8"><ErrorBox msg={err} /></div>;
  if (!user) return <Loader />;
  return (
    <Ctx.Provider value={{ user, users, switchUser, notify }}>
      {children}
      {toast && (
        <div role="status" className={`fixed bottom-4 right-4 z-50 rounded-lg px-4 py-2 text-sm text-white shadow-lg ${toast.kind === 'error' ? 'bg-red-600' : 'bg-green-600'}`}>
          {toast.msg}
        </div>
      )}
    </Ctx.Provider>
  );
}

/* ---------- generic modal ---------- */
export const Modal = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
    <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {children}
    </div>
  </div>
);

/* ---------- Multi-Reaction Voting ---------- */
export const REACTIONS = [['helpful', '👍', 'Helpful'], ['insightful', '💡', 'Insightful'], ['funny', '😂', 'Funny'], ['needsSource', '📎', 'Needs Source']];

export function ReactionBar({ type, id, counts, mine = [], onChange }) {
  const [c, setC] = useState(counts);
  const [m, setM] = useState(mine);
  const { notify } = useApp();

  const toggle = async (k) => {
    const on = m.includes(k), prevC = c, prevM = m;
    setC({ ...c, [k]: Math.max(0, c[k] + (on ? -1 : 1)) });   // optimistic update
    setM(on ? m.filter((x) => x !== k) : [...m, k]);
    try {
      await api.post('/reactions', { targetType: type, targetId: id, type: k });
      onChange?.();
    } catch (e) { setC(prevC); setM(prevM); notify(e.message, 'error'); }  // roll back
  };

  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Reactions">
      {REACTIONS.map(([k, icon, label]) => (
        <button key={k} onClick={() => toggle(k)} aria-pressed={m.includes(k)} title={label}
          className={`rounded-full border px-2.5 py-0.5 text-xs ${m.includes(k) ? 'border-orange-500 bg-orange-100 text-orange-800' : 'bg-white text-gray-600 hover:bg-gray-100'}`}>
          {icon} {label} <b>{c[k] || 0}</b>
        </button>
      ))}
    </div>
  );
}

export function PostCard({ post, onSave }) {
  return (
    <article className={card}>
      <p className="text-xs text-gray-500">r/{post.subreddit} by u/{post.author?.username} on {when(post.createdAt)}</p>
      <h2 className="mt-1 text-lg font-semibold">
        <Link to={`/post/${post._id}`} className="hover:underline">{post.title}</Link>
      </h2>
      <p className="mt-1 line-clamp-2 text-sm text-gray-700">{post.body}</p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <ReactionBar type="post" id={post._id} counts={post.reactionCounts} mine={post.mine} />
        <div className="flex gap-2">
          <Link to={`/post/${post._id}`} className={ghost}>💬 {post.commentCount}</Link>
          <button onClick={() => onSave(post._id)} className={ghost}>🔖 Save</button>
        </div>
      </div>
    </article>
  );
}

export function CommentItem({ c }) {
  return (
    <li className="border-l-2 border-orange-200 pl-3">
      <p className="text-xs text-gray-500">u/{c.author?.username} on {when(c.createdAt)}</p>
      <p className="my-1 whitespace-pre-wrap text-sm">{c.body}</p>
      <ReactionBar type="comment" id={c._id} counts={c.reactionCounts} mine={c.mine} />
    </li>
  );
}

/* ---------- Smart Collections ---------- */
export function SaveModal({ postId, onClose }) {
  const { data, loading } = useFetch('/collections');
  const { notify } = useApp();
  const [cid, setCid] = useState('');
  const [tags, setTags] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const target = cid || data?.[0]?._id;
    if (!target) return;
    setBusy(true);
    try {
      await api.post(`/collections/${target}/items`, { postId, tags, note });
      notify('Saved to collection'); onClose();
    } catch (err) { notify(err.message, 'error'); setBusy(false); }
  };

  return (
    <Modal title="Save to collection" onClose={onClose}>
      {loading ? <Loader /> : !data?.length ? (
        <p className="text-sm">You have no collections yet. <Link to="/collections" className="text-orange-600 underline">Create one</Link> first.</p>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <label className="block text-sm">Collection
            <select className={input} value={cid || data[0]._id} onChange={(e) => setCid(e.target.value)}>
              {data.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          </label>
          <label className="block text-sm">Tags (comma separated)
            <input className={input} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="react, tutorial" />
          </label>
          <label className="block text-sm">Private note
            <textarea className={input} rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className={ghost}>Cancel</button>
            <button disabled={busy} className={btn}>Save</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export function CollectionForm({ initial, onSaved, onClose }) {
  const { notify } = useApp();
  const [f, setF] = useState({ name: '', description: '', color: '#ea580c', isPrivate: true, ...initial });
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (f.name.trim().length < 2) return setError('Name must be at least 2 characters');
    try {
      const body = { name: f.name, description: f.description, color: f.color, isPrivate: f.isPrivate };
      const { data } = initial?._id ? await api.put(`/collections/${initial._id}`, body) : await api.post('/collections', body);
      notify(initial?._id ? 'Collection updated' : 'Collection created'); onSaved(data);
    } catch (err) { setError(err.message); }
  };

  return (
    <Modal title={initial?._id ? 'Edit collection' : 'New collection'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3" noValidate>
        {error && <ErrorBox msg={error} />}
        <label className="block text-sm">Name<input className={input} value={f.name} onChange={set('name')} maxLength={60} required /></label>
        <label className="block text-sm">Description<textarea className={input} rows={2} maxLength={300} value={f.description} onChange={set('description')} /></label>
        <div className="flex items-center gap-4 text-sm">
          <label>Colour <input type="color" value={f.color} onChange={set('color')} /></label>
          <label><input type="checkbox" checked={f.isPrivate} onChange={set('isPrivate')} /> Private</label>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={ghost}>Cancel</button>
          <button className={btn}>Save collection</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Drafts & Scheduler ---------- */
export function DraftCard({ d, onDelete, onUnschedule }) {
  return (
    <li className={card}>
      <p className="text-xs text-gray-500">r/{d.subreddit || 'no subreddit'} • updated {when(d.updatedAt)}</p>
      <h3 className="font-semibold">{d.title || 'Untitled draft'}</h3>
      <p className="line-clamp-2 text-sm text-gray-600">{d.body || 'No content yet'}</p>
      {d.status === 'scheduled' && <p className="mt-1 text-sm font-medium text-blue-700">⏰ Goes live {when(d.scheduledAt)}</p>}
      <div className="mt-3 flex gap-2">
        {d.status === 'published'
          ? <Link className={ghost} to={`/post/${d.publishedPostId}`}>View post</Link>
          : <Link className={ghost} to={`/create/${d._id}`}>Edit</Link>}
        {d.status === 'scheduled' && <button className={ghost} onClick={() => onUnschedule(d)}>Unschedule</button>}
        <button className={`${ghost} text-red-600`} onClick={() => onDelete(d)}>Delete</button>
      </div>
    </li>
  );
}

export function ScheduleModal({ onConfirm, onClose }) {
  const [v, setV] = useState('');
  const [err, setErr] = useState('');
  const min = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4 + 6e4).toISOString().slice(0, 16);
  const go = (e) => {
    e.preventDefault();
    if (!v || new Date(v) <= new Date()) return setErr('Choose a date and time in the future');
    onConfirm(new Date(v).toISOString());
  };
  return (
    <Modal title="Schedule post" onClose={onClose}>
      <form onSubmit={go} className="space-y-3">
        {err && <ErrorBox msg={err} />}
        <label className="block text-sm">Publish at<input type="datetime-local" min={min} className={input} value={v} onChange={(e) => setV(e.target.value)} /></label>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={ghost}>Cancel</button>
          <button className={btn}>Schedule</button>
        </div>
      </form>
    </Modal>
  );
}
