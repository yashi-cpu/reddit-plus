import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { useApp } from './components.jsx';
import { FeedPage, PostPage, CollectionsPage, CollectionDetailPage, DraftsPage, EditorPage } from './pages.jsx';

const link = ({ isActive }) =>
  `rounded-full px-3 py-1.5 text-sm font-medium ${isActive ? 'bg-orange-100 text-orange-700' : 'text-gray-600 hover:bg-gray-100'}`;

export default function App() {
  const { user, users, switchUser } = useApp();
  return (
    <div className="flex min-h-screen flex-col bg-gray-100 text-gray-900">
      <header className="sticky top-0 z-30 border-b bg-white">
        <nav aria-label="Main" className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 py-3">
          <Link to="/" className="mr-3 text-xl font-extrabold text-orange-600">reddit<span className="text-gray-900">plus</span></Link>
          <NavLink to="/" end className={link}>Feed</NavLink>
          <NavLink to="/collections" className={link}>Collections</NavLink>
          <NavLink to="/drafts" className={link}>Drafts</NavLink>
          <Link to="/create" className="rounded-full bg-orange-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-orange-700">+ Create post</Link>
          <label className="ml-auto flex items-center gap-2 text-sm text-gray-600">
            Signed in as
            <select value={user._id} onChange={(e) => switchUser(e.target.value)} className="rounded-lg border px-2 py-1">
              {users.map((u) => <option key={u._id} value={u._id}>u/{u.username}</option>)}
            </select>
          </label>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <Routes key={user._id}>
          <Route path="/" element={<FeedPage />} />
          <Route path="/post/:id" element={<PostPage />} />
          <Route path="/collections" element={<CollectionsPage />} />
          <Route path="/collections/:id" element={<CollectionDetailPage />} />
          <Route path="/drafts" element={<DraftsPage />} />
          <Route path="/create/:draftId?" element={<EditorPage />} />
          <Route path="*" element={<p className="text-gray-600">Page not found. <Link className="text-orange-600 underline" to="/">Back to the feed</Link></p>} />
        </Routes>
      </main>
      <footer className="border-t bg-white py-4 text-center text-sm text-gray-500">
        Reddit Plus: Smart Collections, Multi-Reaction Voting and Drafts &amp; Scheduler. Demo project.
      </footer>
    </div>
  );
}
