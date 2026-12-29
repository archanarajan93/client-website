import { useState } from 'react';
import { useSiteData } from '../lib/data';
import { BUCKETS, publicUrl } from '../lib/storage';
import FilmPlayer from '../components/FilmPlayer';

const NAV = [
  ['about', 'About'],
  ['people', 'People'],
  ['films', 'Films'],
  ['contact', 'Contact'],
];

function Section({ id, label, children }) {
  return (
    <section className="section" id={id}>
      <p className="label">{label}</p>
      {children}
    </section>
  );
}

function Hero({ settings }) {
  return (
    <div className="hero">
      <div className="hero-brand">
        <span className="hero-logo">Olie</span>
        <span className="hero-sub">FILMS</span>
      </div>
      <div className="hero-divider" />
      <div className="hero-copy">
        <p className="hero-tagline">{settings?.tagline || 'Stories that stay.'}</p>
        <p>A cinematic production house crafting films that connect, inspire, and endure.</p>
      </div>
      {settings?.locations && <p className="hero-places">{settings.locations}</p>}
    </div>
  );
}

function People({ people }) {
  if (!people.length) return <p className="muted">Our team will appear here soon.</p>;
  return (
    <ul className="people">
      {people.map((p) => {
        const src = publicUrl(BUCKETS.person, p.image_path);
        return (
          <li key={p.id}>
            {src ? <img src={src} alt={p.name} loading="lazy" /> : <span className="avatar-empty" aria-hidden="true" />}
            <div>
              <h3>{p.name}</h3>
              {p.role && <p className="role">{p.role}</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 20V5M5.5 11.5 12 5l6.5 6.5" />
    </svg>
  );
}

function Films({ films }) {
  const [index, setIndex] = useState(0);
  if (!films.length) return <p className="muted">Films coming soon.</p>;

  const film = films[Math.min(index, films.length - 1)];
  const poster = publicUrl(BUCKETS.thumbnail, film.thumbnail_path);
  const many = films.length > 1;
  const step = (d) => setIndex((i) => (i + d + films.length) % films.length);

  return (
    <div>
      <div className="films">
        {many && (
          <button className="arrow arrow-prev" onClick={() => step(-1)} aria-label="Previous film"><ArrowIcon /></button>
        )}
        <div className="poster-box" style={{ '--poster': poster ? `url("${poster}")` : 'none' }}>
          {poster && <img src={poster} alt={film.title} />}
        </div>
        <FilmPlayer key={film.id} filmId={film.id} hasVideo={Boolean(film.video_path)} title={film.title} poster={poster} />
        {many && (
          <button className="arrow arrow-next" onClick={() => step(1)} aria-label="Next film"><ArrowIcon /></button>
        )}
      </div>
      <h3 className="film-title">{film.title}</h3>
      {film.description && <p className="film-desc">{film.description}</p>}
    </div>
  );
}

function Contact({ s }) {
  if (!s) return null;
  const socials = [s.instagram, s.twitter, s.website].filter(Boolean);
  return (
    <>
      <h2 className="cta">LET&rsquo;S CREATE SOMETHING MEANINGFUL.</h2>
      <p className="contact-main">
        {s.email && <a href={`mailto:${s.email}`}>{s.email}</a>}
        {s.phone && <a href={`tel:${s.phone.replace(/\s/g, '')}`}>{s.phone}</a>}
      </p>
      {socials.length > 0 && <p className="socials">{socials.join('   ·   ')}</p>}
      <div className="fine">
        {s.gst_no && <p>GST NO: {s.gst_no}</p>}
        {s.address && <p>{s.address}</p>}
      </div>
      {s.locations && <p className="label places">{s.locations}</p>}
    </>
  );
}

export default function Home() {
  const { loading, error, settings, people, films } = useSiteData();

  return (
    <div className="page">
      <header className="top">
        <nav aria-label="Main navigation">
          {NAV.map(([id, text]) => (
            <a key={id} href={`#${id}`}>{text.toUpperCase()}</a>
          ))}
        </nav>
      </header>

      <main>
        <Hero settings={settings} />

        {error === 'not-configured' && (
          <p className="notice">Connect Supabase to load content: copy <code>.env.example</code> to <code>.env</code> and add your project URL and anon key.</p>
        )}
        {error && error !== 'not-configured' && <p className="notice">Could not load content: {error}</p>}

        {!loading && !error && (
          <>
            <Section id="about" label="About Olie Films">
              <h2 className="about-title">{settings?.about_title}</h2>
              <p className="about-text">{settings?.about_text}</p>
              {settings?.motto && <p className="motto">{settings.motto.toUpperCase()}</p>}
            </Section>

            <Section id="people" label="People"><People people={people} /></Section>
            <Section id="films" label="Films"><Films films={films} /></Section>
            <Section id="contact" label="Contact"><Contact s={settings} /></Section>
          </>
        )}
      </main>
    </div>
  );
}
