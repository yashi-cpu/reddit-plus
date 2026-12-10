import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { useFetch } from './api';
import {
  btn, ghost, input, card, when, useApp, Loader, ErrorBox, ReactionBar, REACTIONS, PostCard, CommentItem,
  SaveModal, CollectionForm, DraftCard, ScheduleModal,
} from './components.jsx';

/* ================= Feed ================= */
export function FeedPage() {
  const [posts, setPosts] = useState([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [saveId, setSaveId] = useState(null);

  useEffect(() => {
    setLoading(true);
    api.get('/posts', { params: { page, limit: 6 } })
      .then(({ data }) => { setPosts((p) => (page === 1 ? data.posts : [...p, ...data.posts])); setPages(data.pages); })
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, [page]);

  return (
    <section aria-labelledby="feed-h" className="space-y-4">
      <h1 id="feed-h" className="text-2xl font-bold">Home feed</h1>
      {err && <ErrorBox msg={err} />}
      <div className="grid gap-4 md:grid-cols-2">
        {posts.map((p) => <PostCard key={p._id} post={p} onSave={setSaveId} />)}
      </div>
      {loading && <Loader />}
      {!loading && page < pages && <button className={ghost} onClick={() => setPage(page + 1)}>Load more</button>}
      {saveId && <SaveModal postId={saveId} onClose={() => setSaveId(null)} />}
    </section>
  );
}

/* ================= Post detail ================= */
export function PostPage() {
  const { id } = useParams();
  const { data, loading, error, reload } = useFetch(`/posts/${id}`);
  const stats = useFetch(`/reactions/stats/${id}`);
  const { notify } = useApp();
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [save, setSave] = useState(false);

  if (loading && !data) return <Loader />;
  if (error) return <ErrorBox msg={error} />;
  const { post, comments } = data;
  const total = Object.values(stats.data || {}).reduce((a, b) => a + b, 0);

  const addComment = async (e) => {
    e.preventDefault();
    if (!text.trim()) return notify('Write something first', 'error');
    setSaving(true);
    try { await api.post(`/posts/${id}/comments`, { body: text }); setText(''); notify('Comment added'); reload(); }
    catch (err) { notify(err.message, 'error'); }
    setSaving(false);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <article className="space-y-4 lg:col-span-2">
        <div className={card}>
          <p className="text-xs text-gray-500">r/{post.subreddit} by u/{post.author?.username} on {when(post.createdAt)}</p>
          <h1 className="mt-1 text-2xl font-bold">{post.title}</h1>
          <p className="mt-2 whitespace-pre-wrap text-gray-800">{post.body}</p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <ReactionBar type="post" id={post._id} counts={post.reactionCounts} mine={post.mine} onChange={stats.reload} />
            <button className={ghost} onClick={() => setSave(true)}>🔖 Save</button>
          </div>
        </div>
        <section className={card} aria-labelledby="cm-h">
          <h2 id="cm-h" className="mb-3 font-semibold">{comments.length} comments</h2>
          <form onSubmit={addComment} className="mb-4 space-y-2">
            <label className="sr-only" htmlFor="cm">Add a comment</label>
            <textarea id="cm" className={input} rows={3} placeholder="What are your thoughts?" value={text} onChange={(e) => setText(e.target.value)} />
            <button disabled={saving} className={btn}>Comment</button>
          </form>
          <ul className="space-y-4">{comments.map((c) => <CommentItem key={c._id} c={c} />)}</ul>
        </section>
      </article>
      <aside className={`${card} h-fit`} aria-labelledby="st-h">
        <h2 id="st-h" className="mb-2 font-semibold">Why people valued this</h2>
        {total === 0 ? <p className="text-sm text-gray-500">No reactions yet. Be the first.</p> : (
          <ul className="space-y-2">
            {REACTIONS.map(([k, icon, label]) => (
              <li key={k} className="text-sm">
                <div className="flex justify-between"><span>{icon} {label}</span><b>{stats.data[k]}</b></div>
                <div className="h-2 rounded bg-gray-100"><div className="h-2 rounded bg-orange-500" style={{ width: `${(stats.data[k] / total) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        )}
      </aside>
      {save && <SaveModal postId={id} onClose={() => setSave(false)} />}
    </div>
  );
}

/* ================= Collections ================= */
export function CollectionsPage() {
  const { data, loading, error, reload } = useFetch('/collections');
  const { notify } = useApp();
  const [form, setForm] = useState(null);

  const del = async (c) => {
    if (!confirm(`Delete "${c.name}" and its saved items?`)) return;
    try { await api.delete(`/collections/${c._id}`); notify('Collection deleted'); reload(); }
    catch (e) { notify(e.message, 'error'); }
  };

  return (
    <section aria-labelledby="col-h" className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 id="col-h" className="text-2xl font-bold">My collections</h1>
        <button className={btn} onClick={() => setForm({})}>+ New collection</button>
      </div>
      {loading && <Loader />}
      {error && <ErrorBox msg={error} />}
      {data?.length === 0 && <p className="text-gray-600">No collections yet. Create one, then use Save on any post.</p>}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data?.map((c) => (
          <li key={c._id} className={`${card} border-t-4`} style={{ borderTopColor: c.color }}>
            <h2 className="font-semibold"><Link to={`/collections/${c._id}`} className="hover:underline">{c.name}</Link></h2>
            <p className="text-sm text-gray-600">{c.description || 'No description'}</p>
            <p className="mt-2 text-xs text-gray-500">{c.items.length} saved • {c.isPrivate ? 'Private' : 'Public'}</p>
            <div className="mt-3 flex gap-2">
              <button className={ghost} onClick={() => setForm(c)}>Edit</button>
              <button className={`${ghost} text-red-600`} onClick={() => del(c)}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
      {form && <CollectionForm initial={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
    </section>
  );
}

export function CollectionDetailPage() {
  const { id } = useParams();
  const { data, loading, error, reload } = useFetch(`/collections/${id}`);
  const { notify } = useApp();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const [editCol, setEditCol] = useState(false);

  if (loading && !data) return <Loader />;
  if (error) return <ErrorBox msg={error} />;
  const items = data.items.filter((i) => i.post).filter((i) =>
    `${i.post.title} ${i.tags.join(' ')} ${i.note}`.toLowerCase().includes(q.toLowerCase()));

  const remove = async (i) => {
    try { await api.delete(`/collections/${id}/items/${i.post._id}`); notify('Removed from collection'); reload(); }
    catch (e) { notify(e.message, 'error'); }
  };
  const saveItem = async (e) => {
    e.preventDefault();
    try { await api.patch(`/collections/${id}/items/${edit.post._id}`, { tags: edit.tagText, note: edit.note }); notify('Item updated'); setEdit(null); reload(); }
    catch (err) { notify(err.message, 'error'); }
  };

  return (
    <section className="space-y-4">
      <Link to="/collections" className="text-sm text-orange-600 underline">← All collections</Link>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold" style={{ color: data.color }}>{data.name}</h1>
        <button className={ghost} onClick={() => setEditCol(true)}>Edit collection</button>
      </div>
      <p className="text-gray-600">{data.description}</p>
      <label className="block"><span className="sr-only">Search saved posts</span>
        <input className={input} placeholder="Search by title, tag or note…" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {items.length === 0 && <p className="text-gray-600">Nothing here yet.</p>}
      <ul className="space-y-3">
        {items.map((i) => (
          <li key={i.post._id} className={card}>
            <p className="text-xs text-gray-500">r/{i.post.subreddit} • saved {when(i.savedAt)}</p>
            <h2 className="font-semibold"><Link to={`/post/${i.post._id}`} className="hover:underline">{i.post.title}</Link></h2>
            <div className="mt-1 flex flex-wrap gap-1">
              {i.tags.map((t) => <button key={t} onClick={() => setQ(t)} className="rounded-full bg-orange-100 px-2 py-0.5 text-xs text-orange-800">#{t}</button>)}
            </div>
            {i.note && <p className="mt-2 rounded bg-yellow-50 p-2 text-sm">📝 {i.note}</p>}
            <div className="mt-3 flex gap-2">
              <button className={ghost} onClick={() => setEdit({ ...i, tagText: i.tags.join(', ') })}>Edit tags and note</button>
              <button className={`${ghost} text-red-600`} onClick={() => remove(i)}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
      {edit && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4" onClick={() => setEdit(null)}>
          <form role="dialog" aria-modal="true" aria-label="Edit saved item" onSubmit={saveItem} onClick={(e) => e.stopPropagation()} className="w-full max-w-md space-y-3 rounded-xl bg-white p-5">
            <h2 className="text-lg font-bold">Edit saved item</h2>
            <label className="block text-sm">Tags<input className={input} value={edit.tagText} onChange={(e) => setEdit({ ...edit, tagText: e.target.value })} /></label>
            <label className="block text-sm">Note<textarea className={input} rows={3} maxLength={500} value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></label>
            <div className="flex justify-end gap-2"><button type="button" className={ghost} onClick={() => setEdit(null)}>Cancel</button><button className={btn}>Save</button></div>
          </form>
        </div>
      )}
      {editCol && <CollectionForm initial={data} onClose={() => setEditCol(false)} onSaved={() => { setEditCol(false); reload(); }} />}
    </section>
  );
}

/* ================= Drafts ================= */
const TABS = [['draft', 'Drafts'], ['scheduled', 'Scheduled'], ['published', 'Published']];

export function DraftsPage() {
  const [tab, setTab] = useState('draft');
  const { data, loading, error, reload } = useFetch(`/drafts?status=${tab}`);
  const { notify } = useApp();

  const del = async (d) => {
    if (!confirm('Delete this draft?')) return;
    try { await api.delete(`/drafts/${d._id}`); notify('Draft deleted'); reload(); } catch (e) { notify(e.message, 'error'); }
  };
  const unschedule = async (d) => {
    try { await api.patch(`/drafts/${d._id}/schedule`, { scheduledAt: null }); notify('Moved back to drafts'); reload(); } catch (e) { notify(e.message, 'error'); }
  };

  return (
    <section aria-labelledby="dr-h" className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 id="dr-h" className="text-2xl font-bold">Drafts and scheduled posts</h1>
        <Link to="/create" className={btn}>+ New draft</Link>
      </div>
      <div role="tablist" className="flex gap-2">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`rounded-full px-4 py-1.5 text-sm ${tab === k ? 'bg-orange-600 text-white' : 'bg-white border'}`}>{label}</button>
        ))}
      </div>
      {loading && <Loader />}
      {error && <ErrorBox msg={error} />}
      {data?.length === 0 && <p className="text-gray-600">Nothing here yet.</p>}
      <ul className="grid gap-4 md:grid-cols-2">
        {data?.map((d) => <DraftCard key={d._id} d={d} onDelete={del} onUnschedule={unschedule} />)}
      </ul>
    </section>
  );
}

/* ================= Editor with autosave ================= */
export function EditorPage() {
  const { draftId } = useParams();
  const navigate = useNavigate();
  const { notify } = useApp();
  const [form, setForm] = useState({ subreddit: '', title: '', body: '' });
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(!!draftId);
  const [sched, setSched] = useState(false);
  const idRef = useRef(draftId);      // current draft id (kept in a ref so autosave never causes re-renders)
  const timer = useRef(null);         // debounce timer
  const dirty = useRef(false);

  // load an existing draft
  useEffect(() => {
    if (!draftId) return;
    api.get(`/drafts/${draftId}`)
      .then(({ data }) => setForm({ subreddit: data.subreddit, title: data.title, body: data.body }))
      .catch((e) => { notify(e.message, 'error'); navigate('/drafts'); })
      .finally(() => setLoading(false));
  }, []); // eslint-disable-line

  const save = async () => {
    if (!form.title && !form.body && !form.subreddit) return;
    try {
      if (idRef.current) await api.put(`/drafts/${idRef.current}`, form);
      else {
        const { data } = await api.post('/drafts', form);
        idRef.current = data._id;
        navigate(`/create/${data._id}`, { replace: true });
      }
      dirty.current = false; setStatus('Draft saved');
    } catch (e) { setStatus('Autosave failed'); throw e; }
  };

  // debounced autosave: 2s after the last keystroke
  useEffect(() => {
    if (!dirty.current) return;
    setStatus('Typing…');
    timer.current = setTimeout(() => save().catch(() => {}), 2000);
    return () => clearTimeout(timer.current);
  }, [form]); // eslint-disable-line

  const change = (k) => (e) => { dirty.current = true; setForm({ ...form, [k]: e.target.value }); };
  const flush = async () => { clearTimeout(timer.current); await save(); return idRef.current; };
  const valid = () => {
    if (!form.subreddit.trim() || !form.title.trim()) { notify('Add a subreddit and a title first', 'error'); return false; }
    return true;
  };

  const publish = async () => {
    if (!valid()) return;
    try { const id = await flush(); const { data } = await api.post(`/drafts/${id}/publish`); notify('Post published'); navigate(`/post/${data.post._id}`); }
    catch (e) { notify(e.message, 'error'); }
  };
  const schedule = async (iso) => {
    try { const id = await flush(); await api.patch(`/drafts/${id}/schedule`, { scheduledAt: iso }); notify('Post scheduled'); navigate('/drafts'); }
    catch (e) { notify(e.message, 'error'); setSched(false); }
  };

  if (loading) return <Loader />;
  return (
    <section aria-labelledby="ed-h" className="mx-auto max-w-2xl space-y-3">
      <h1 id="ed-h" className="text-2xl font-bold">Create post</h1>
      <label className="block text-sm">Subreddit
        <div className="flex items-center gap-1"><span className="text-gray-500">r/</span><input className={input} value={form.subreddit} onChange={change('subreddit')} placeholder="webdev" /></div>
      </label>
      <label className="block text-sm">Title<input className={input} maxLength={300} value={form.title} onChange={change('title')} /></label>
      <label className="block text-sm">Body<textarea className={input} rows={10} value={form.body} onChange={change('body')} /></label>
      <div className="flex flex-wrap items-center gap-2">
        <button className={btn} onClick={publish}>Publish now</button>
        <button className={ghost} onClick={() => valid() && setSched(true)}>⏰ Schedule</button>
        <button className={ghost} onClick={() => flush().then(() => notify('Draft saved')).catch((e) => notify(e.message, 'error'))}>Save draft</button>
        <span role="status" className="ml-auto text-sm text-gray-500">{status}</span>
      </div>
      {sched && <ScheduleModal onConfirm={schedule} onClose={() => setSched(false)} />}
    </section>
  );
}
