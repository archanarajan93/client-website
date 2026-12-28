import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const FIELDS = [
  ['tagline', 'Tagline (hero)'],
  ['about_title', 'About heading'],
  ['about_text', 'About text', 'textarea'],
  ['motto', 'Motto line'],
  ['email', 'Email'],
  ['phone', 'Phone'],
  ['instagram', 'Instagram handle'],
  ['twitter', 'X / Twitter handle'],
  ['website', 'Website'],
  ['gst_no', 'GST number'],
  ['address', 'Address', 'textarea'],
  ['locations', 'Locations (e.g. Cochin · Bengaluru)'],
];

export default function SettingsForm() {
  const [values, setValues] = useState(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.from('site_settings').select('*').eq('id', 1).maybeSingle().then(({ data, error: err }) => {
      if (err) setError(err.message);
      setValues(data ?? {});
    });
  }, []);

  async function save(e) {
    e.preventDefault();
    setStatus('');
    setError('');
    const { error: err } = await supabase.from('site_settings').upsert({ ...values, id: 1 });
    if (err) setError(err.message);
    else setStatus('Saved.');
  }

  if (!values) return <p className="muted">Loading…</p>;

  return (
    <form className="editor" onSubmit={save}>
      {FIELDS.map(([name, label, type]) => (
        <div className="field" key={name}>
          <label htmlFor={name}>{label}</label>
          {type === 'textarea' ? (
            <textarea id={name} rows={4} value={values[name] ?? ''} onChange={(e) => setValues({ ...values, [name]: e.target.value })} />
          ) : (
            <input id={name} value={values[name] ?? ''} onChange={(e) => setValues({ ...values, [name]: e.target.value })} />
          )}
        </div>
      ))}
      {error && <p className="error">{error}</p>}
      {status && <p className="ok">{status}</p>}
      <button className="btn">Save</button>
    </form>
  );
}
