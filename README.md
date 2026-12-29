# Olie Films website

React + Vite single-page site backed entirely by Supabase (database, file storage, owner login, one small Edge Function). There is no separate server, and everything runs on free plans.

- **Public site** (`/`): About, People, Films (thumbnail + streaming player), Contact.
- **Owner dashboard** (`/admin`): add, edit, reorder and delete **films** (thumbnail + video upload) and **people** (name + photo), and edit the site text and contact details.

## Video streaming

- Videos are stored in a **private** bucket (`film-videos`). Nothing is loaded until a visitor presses play.
- On play, the page asks the `play-url` Edge Function for a link that expires after about an hour, and the browser streams the film in small pieces. The player has no download button, right-click menu or picture-in-picture.
- This stops casual saving and link sharing. It cannot stop screen recording, and a technical user could still save the file during the hour the link is valid.

## Setup

See [docs/client-setup-guide.md](docs/client-setup-guide.md) for the complete step-by-step guide (accounts, Supabase, film preparation, hosting, handover and troubleshooting). In short:

1. Create a Supabase project and copy the project URL and **anon** key.
2. Run [supabase/schema.sql](supabase/schema.sql) in the SQL Editor.
3. Create the owner user, turn off public sign-ups, and register the owner in `admins`.
4. Deploy the `play-url` function from [supabase/functions/play-url](supabase/functions/play-url/index.ts).
5. Copy `.env.example` to `.env`, fill in the URL and anon key, then `npm install` and `npm run dev`. Sign in at `/admin`.

## Uploads

- Images are resized in the browser and stored as WebP.
- Videos use resumable uploads with a progress bar. MP4 and WebM are accepted. Export films as H.264 MP4 marked **"Web optimized"** (HandBrake tick box, or `ffmpeg -movflags +faststart`) so playback starts quickly.
- The Supabase **free plan limits each file to 50 MB**, with 1 GB total storage and about 5 GB of bandwidth a month. After upgrading, raise `file_size_limit` for `film-videos` in `schema.sql` (or the bucket settings) and set `VITE_MAX_VIDEO_MB` in `.env`.
- Free projects pause after about a week of inactivity. Visit the site or use a scheduled ping to keep it awake, or upgrade the plan.

## Deploy

`npm run build` creates `dist/`. The project is set up for **Cloudflare** (free): [wrangler.jsonc](wrangler.jsonc) tells Cloudflare to serve `dist/` and fall back to the app for any other path, so `/admin` works on refresh. In Cloudflare use build command `npm run build` and deploy command `npx wrangler deploy`, and add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as **build** variables (Vite bakes them in at build time).

On another static host (Netlify, Render and so on) use publish directory `dist` and add a rewrite from `/*` to `/index.html`, since `wrangler.jsonc` only applies to Cloudflare.
