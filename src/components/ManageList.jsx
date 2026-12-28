import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  MAX_VIDEO_MB,
  publicUrl,
  removeFile,
  uploadImage,
  uploadVideo,
  validateImage,
  validateVideo,
} from '../lib/storage';

function FileField({ spec, row, picked, onPick, onError }) {
  const preview = useMemo(() => (picked && spec.kind === 'image' ? URL.createObjectURL(picked) : null), [picked, spec.kind]);
  const existing = row?.[spec.field];
  const existingUrl = publicUrl(spec.bucket, existing);

  function handle(e) {
    const file = e.target.files[0];
    if (!file) return;
    const problem = spec.kind === 'video' ? validateVideo(file) : validateImage(file);
    if (problem) {
      onError(problem);
      e.target.value = '';
      return;
    }
    onError('');
    onPick(file);
  }

  return (
    <div className="field">
      <label>{spec.label}</label>
      {spec.kind === 'image' && (preview || existingUrl) && (
        <img className="thumb" src={preview || existingUrl} alt="" />
      )}
      {spec.kind === 'video' && !picked && existing && <p className="hint">A video is already uploaded. Choose a file to replace it.</p>}
      <input
        type="file"
        accept={spec.kind === 'video' ? 'video/mp4,video/webm' : 'image/jpeg,image/png,image/webp'}
        onChange={handle}
      />
      {spec.kind === 'video' && (
        <p className="hint">MP4 or WebM, up to {MAX_VIDEO_MB} MB. Export it as "Web optimized" so it starts playing quickly.</p>
      )}
    </div>
  );
}

function Editor({ config, row, nextOrder, onDone, onCancel }) {
  const { table, fields, files } = config;
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, row?.[f.name] ?? ''])));
  const [picked, setPicked] = useState({});
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const uploaded = [];
    try {
      const patch = { ...values };
      for (const spec of files) {
        const file = picked[spec.field];
        if (!file) continue;
        const path =
          spec.kind === 'video'
            ? await uploadVideo(file, setProgress)
            : await uploadImage(spec.bucket, file, spec.maxDim);
        uploaded.push({ bucket: spec.bucket, path });
        patch[spec.field] = path;
      }

      const query = row
        ? supabase.from(table).update(patch).eq('id', row.id)
        : supabase.from(table).insert({ ...patch, sort_order: nextOrder });
      const { error: dbError } = await query;
      if (dbError) throw dbError;

      // Replaced files are no longer referenced, so clean them up (best effort).
      await Promise.allSettled(
        files.filter((s) => picked[s.field] && row?.[s.field]).map((s) => removeFile(s.bucket, row[s.field])),
      );
      onDone();
    } catch (err) {
      await Promise.allSettled(uploaded.map((u) => removeFile(u.bucket, u.path)));
      setError(err.message || 'Something went wrong. Please try again.');
      setBusy(false);
      setProgress(null);
    }
  }

  return (
    <form className="editor" onSubmit={save}>
      <h3>{row ? `Edit ${config.noun}` : `Add ${config.noun}`}</h3>
      {fields.map((f) => (
        <div className="field" key={f.name}>
          <label htmlFor={f.name}>{f.label}</label>
          {f.type === 'textarea' ? (
            <textarea id={f.name} rows={4} value={values[f.name]} required={f.required}
              onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} />
          ) : (
            <input id={f.name} value={values[f.name]} required={f.required}
              onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} />
          )}
        </div>
      ))}
      {files.map((spec) => (
        <FileField key={spec.field} spec={spec} row={row} picked={picked[spec.field]}
          onPick={(file) => setPicked({ ...picked, [spec.field]: file })} onError={setError} />
      ))}
      {busy && progress !== null && (
        <div className="progress" role="progressbar" aria-valuenow={progress}>
          <div style={{ width: `${progress}%` }} />
          <span>Uploading video… {progress}%</span>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  );
}

export default function ManageList({ config }) {
  const { table, noun, thumb, title, subtitle } = config;
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | row

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.from(table).select('*').order('sort_order').order('created_at');
    if (err) setError(err.message);
    else setRows(data);
    setLoading(false);
  }, [table]);

  useEffect(() => { load(); }, [load]);

  async function remove(row) {
    if (!window.confirm(`Delete this ${noun}? This cannot be undone.`)) return;
    setError('');
    const { error: err } = await supabase.from(table).delete().eq('id', row.id);
    if (err) return setError(err.message);
    await Promise.allSettled(config.files.map((s) => removeFile(s.bucket, row[s.field])));
    load();
  }

  async function move(index, dir) {
    const next = [...rows];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    const results = await Promise.all(
      next.map((r, i) => (r.sort_order === i ? null : supabase.from(table).update({ sort_order: i }).eq('id', r.id))),
    );
    const failed = results.find((r) => r?.error);
    if (failed) setError(failed.error.message);
    load();
  }

  if (editing) {
    const nextOrder = rows.reduce((max, r) => Math.max(max, r.sort_order), -1) + 1;
    return (
      <Editor config={config} row={editing === 'new' ? null : editing} nextOrder={nextOrder}
        onCancel={() => setEditing(null)} onDone={() => { setEditing(null); load(); }} />
    );
  }

  return (
    <div>
      <button className="btn" onClick={() => setEditing('new')}>+ Add {noun}</button>
      {error && <p className="error">{error}</p>}
      {loading ? <p className="muted">Loading…</p> : rows.length === 0 ? (
        <p className="muted">No {noun}s yet.</p>
      ) : (
        <ul className="rows">
          {rows.map((row, i) => {
            const src = publicUrl(thumb.bucket, row[thumb.field]);
            return (
              <li key={row.id}>
                {src ? <img className="thumb small" src={src} alt="" /> : <span className="thumb small empty" />}
                <div className="row-text">
                  <strong>{title(row)}</strong>
                  {subtitle && <span>{subtitle(row)}</span>}
                </div>
                <div className="row-actions">
                  <button className="icon" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
                  <button className="icon" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Move down">↓</button>
                  <button className="btn ghost" onClick={() => setEditing(row)}>Edit</button>
                  <button className="btn danger" onClick={() => remove(row)}>Delete</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
