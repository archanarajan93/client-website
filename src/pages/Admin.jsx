import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { isConfigured } from '../lib/supabase';
import { BUCKETS } from '../lib/storage';
import ManageList from '../components/ManageList';
import SettingsForm from '../components/SettingsForm';

const FILMS = {
  table: 'films',
  noun: 'film',
  title: (r) => r.title,
  subtitle: (r) => (r.video_path ? 'Video uploaded' : 'No video yet'),
  thumb: { field: 'thumbnail_path', bucket: BUCKETS.thumbnail },
  fields: [
    { name: 'title', label: 'Film title', required: true },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
  files: [
    { field: 'thumbnail_path', label: 'Thumbnail / poster', kind: 'image', bucket: BUCKETS.thumbnail, maxDim: 1200 },
    { field: 'video_path', label: 'Video', kind: 'video', bucket: BUCKETS.video },
  ],
};

const PEOPLE = {
  table: 'people',
  noun: 'person',
  title: (r) => r.name,
  subtitle: (r) => r.role,
  thumb: { field: 'image_path', bucket: BUCKETS.person },
  fields: [
    { name: 'name', label: 'Name', required: true },
    { name: 'role', label: 'Role (e.g. Founder · Cinematographer)' },
  ],
  files: [{ field: 'image_path', label: 'Photo', kind: 'image', bucket: BUCKETS.person, maxDim: 600 }],
};

const TABS = [
  ['films', 'Films'],
  ['people', 'People'],
  ['settings', 'Site text'],
];

function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error: err } = await signIn(email, password);
    if (err) setError('Incorrect email or password.');
    setBusy(false);
  }

  return (
    <form className="editor login" onSubmit={submit}>
      <h2>Owner sign in</h2>
      <div className="field">
        <label htmlFor="email">Email</label>
        <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </div>
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
  );
}

export default function Admin() {
  const { session, isAdmin, loading, signOut } = useAuth();
  const [tab, setTab] = useState('films');

  let body;
  if (!isConfigured) body = <p className="notice">Supabase is not configured. Add your keys to <code>.env</code>.</p>;
  else if (loading) body = <p className="muted">Loading…</p>;
  else if (!session) body = <Login />;
  else if (!isAdmin) {
    body = (
      <div className="editor">
        <p className="error">This account is not authorised to manage the site.</p>
        <button className="btn ghost" onClick={signOut}>Sign out</button>
      </div>
    );
  } else {
    body = (
      <>
        <div className="tabs" role="tablist">
          {TABS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>
        {tab === 'films' && <ManageList key="films" config={FILMS} />}
        {tab === 'people' && <ManageList key="people" config={PEOPLE} />}
        {tab === 'settings' && <SettingsForm />}
      </>
    );
  }

  return (
    <div className="admin">
      <header className="admin-top">
        <h1>Olie Films <span>Dashboard</span></h1>
        <div>
          <Link to="/" className="btn ghost">View site</Link>
          {session && <button className="btn ghost" onClick={signOut}>Sign out</button>}
        </div>
      </header>
      {body}
    </div>
  );
}
