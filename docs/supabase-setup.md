# Supabase setup, step by step

Everything here is on the free plan. Supabase's dashboard labels change from time to time, so if a name differs slightly, look for the closest match.

## 1. Create the project

1. Sign in at [supabase.com/dashboard](https://supabase.com/dashboard) (GitHub login is fine) and choose **New project**.
2. Fill in the form like this:

   | Field | What to choose |
   |---|---|
   | Organization | Your own (Free). |
   | GitHub (optional) | Leave empty. This is for syncing schema changes from a repository, which we don't need. |
   | Project name | `olie-films` (lowercase, hyphen). You can rename it later in Project Settings. |
   | Database password | Click **Generate a password**, press **Copy**, and store it in a password manager. The app never uses it, but you can't view it again later. |
   | Region | **South Asia (Mumbai)**, the closest to Kerala and Bengaluru. In the form open **Need a specific region?** and pick it, because the default *Asia-Pacific* is a broad group. **The region cannot be changed later.** |
   | Enable Data API | **Keep ticked.** The website talks to the database through it. |
   | Grant API access to new tables automatically | Either way works. `schema.sql` grants access explicitly, so leaving it unticked is the safer choice. |
   | Enable RLS on new tables automatically | **Tick it.** It's a safety net so any table added later is locked down by default. `schema.sql` already enables RLS on its own tables. |
   | Advanced configuration | Leave the defaults. |

3. Click **Create new project** and wait about two minutes.

## Naming conventions

The code refers to these names, so create them exactly as written and don't rename them later.

| Thing | Convention | Names used here |
|---|---|---|
| Supabase project | lowercase, hyphens (free to choose) | `olie-films` |
| Tables | lowercase `snake_case`, plural for lists | `films`, `people`, `admins`, `site_settings` (single row) |
| Columns | lowercase `snake_case`, file columns end in `_path` | `sort_order`, `thumbnail_path`, `video_path`, `image_path` |
| Storage buckets | lowercase, hyphens, named by content | `film-videos`, `film-thumbnails`, `people-images` |
| Uploaded files | random id plus extension, so names never clash | `3f2a….webp`, `9b1c….mp4` |
| Edge Functions | lowercase, hyphens, verb-noun | `play-url` |
| Environment variables | `UPPER_SNAKE_CASE`, browser-visible ones start with `VITE_` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_MAX_VIDEO_MB` |
| Owner login | A real email the client controls, not the developer's | `owner@clientdomain.com` |

## 2. Copy the two public keys

1. Open **Project Settings → API Keys** (or the **Connect** button at the top).
2. Copy the **Project URL**, which looks like `https://abcdxyz.supabase.co`. The part before `.supabase.co` is your **project ref**.
3. Copy the **anon** key (labelled *anon / public*, or *publishable* on newer projects). Either works.
4. Never copy the `service_role` / *secret* key into this app.

## 3. Create the tables, buckets and rules

1. Open **SQL Editor → New query**.
2. Paste the whole of [supabase/schema.sql](../supabase/schema.sql) and press **Run**. It should finish with "Success".
3. Check the result:
   - **Table Editor** shows `films`, `people`, `site_settings` and `admins`. `site_settings` already has one row.
   - **Storage** shows three buckets: `film-thumbnails` and `people-images` (public) and `film-videos` (**not** public).

## 4. Create the owner login

1. Open **Authentication → Users → Add user → Create new user**.
2. Enter the owner's email and a strong password, and tick **Auto Confirm User**.
3. Open **Authentication → Sign In / Providers** (shown as **Providers** in some versions) and turn **off** *Allow new users to sign up*. This stops anyone else creating an account.
4. Back in **SQL Editor**, make that user the owner (use the same email):

   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'owner@example.com';
   ```

   It should say one row was inserted. If it says zero, the email doesn't match.

## 5. Deploy the `play-url` function

This small function creates the expiring video links. Pick **one** method.

### Method A: Supabase dashboard (no tools to install)

1. Open **Edge Functions → Deploy a new function → Via Editor**.
2. Name it exactly `play-url`.
3. Replace the sample code with the contents of [supabase/functions/play-url/index.ts](../supabase/functions/play-url/index.ts) and deploy.
4. Open the function's settings and turn **off** *Verify JWT* (the function is public because visitors aren't signed in). Save.

### Method B: Supabase CLI

From the project folder:

```powershell
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase functions deploy play-url --no-verify-jwt
```

If the CLI insists on Docker, use Method A instead.

### Check that it works

Run this in PowerShell, replacing the two placeholders. A made-up film id should return **404 "Video not found"**, which proves the function is live and reaching your database.

```powershell
Invoke-RestMethod -Method Post `
  -Uri "https://YOUR_PROJECT_REF.supabase.co/functions/v1/play-url" `
  -Headers @{ apikey = "YOUR_ANON_KEY" } `
  -ContentType "application/json" `
  -Body '{"filmId":"11111111-1111-4111-8111-111111111111"}'
```

Optional: once the site has a domain, restrict the function to it with `npx supabase secrets set SITE_ORIGIN=https://www.yourdomain.com`.

## 6. Connect the website

1. Copy `.env.example` to `.env` and fill it in:

   ```
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

2. Run `npm install`, then `npm run dev`.

## 7. Try it end to end

1. Prepare a test film: H.264 **MP4**, under **50 MB**, exported as **Web optimized** (HandBrake has a tick box for this) so it starts quickly.
2. Open `http://localhost:5173/admin`, sign in as the owner, and add a film with a thumbnail and the video. Wait for the progress bar to finish.
3. Open the home page and press play on the film. It should start within a second or two, and seeking should jump straight to that point.
4. Confirm it is protected:
   - The player shows no download button and no right-click menu.
   - Open `https://YOUR_PROJECT_REF.supabase.co/storage/v1/object/public/film-videos/<the-file-name>` in a browser. It should return an error, because the bucket is private.
5. Add a person with a photo and check the Contact details in the **Site text** tab.

## 8. Go live

1. Run `npm run build` and host the `dist/` folder on a free static host (Cloudflare Pages, Netlify or Vercel).
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables on the host.
3. Free Supabase projects pause after about a week with no activity. A visit to the site every few days prevents it, or schedule a free pinger, or upgrade the plan later.

## Troubleshooting

| Problem | Likely cause and fix |
|---|---|
| The site loads but shows "permission denied for table …" | The grants in `schema.sql` did not run. Re-run the whole file (it is safe to run again). |
| Sign in works but the dashboard says "not authorised" | The owner is not in `admins`. Re-run the step 4 insert with the exact email. |
| Upload fails with "exceeded the maximum allowed size" | The file is over 50 MB. Compress it. Also check **Storage → Settings** for the global file size limit. |
| Thumbnail or video upload says "new row violates row-level security" | You are not signed in as the owner, or the owner is not in `admins`. |
| Pressing play shows "Could not load the video" | The `play-url` function isn't deployed or has *Verify JWT* turned on. Re-check step 5. |
| The film plays but starts slowly or can't be skipped | The MP4 isn't "Web optimized". Re-export it. |
| Playback stops after a long pause | The link lasts about an hour. Press play again and it resumes from where it stopped. |
