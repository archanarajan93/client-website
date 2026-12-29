# Olie Films: complete setup guide (from zero, using the client's accounts)

This guide records everything we did for the demo, in the order to repeat it for the client. It covers:

1. Accounts you need
2. Preparing the code
3. Supabase project, database, storage, owner login and the video-link function
4. Preparing the films
5. Running and testing locally
6. Hosting on Cloudflare
7. Going live, handover and moving from the demo to the client
8. Naming conventions, limits and troubleshooting

> **Use the client's own email for every account** (Supabase, Cloudflare and GitHub if the code will live with them), so the client owns everything from day one. The demo used the developer's email, so section 8 lists what changes when you switch to the client's.

Dashboard labels change from time to time. If a name differs slightly, look for the closest match.

---

## 1. What you are building

| Part | Where it lives | Cost |
|---|---|---|
| Website and owner dashboard (React + Vite) | Cloudflare (static hosting) | Free |
| Database (films, people, site text) | Supabase Postgres | Free plan |
| Images (thumbnails, photos) | Supabase Storage, public buckets | Free plan |
| Videos | Supabase Storage, **private** bucket | Free plan |
| Owner login | Supabase Auth | Free plan |
| Expiring video links | One Supabase Edge Function, `play-url` | Free plan |

There is no server to run. The browser talks directly to Supabase, and database rules (Row Level Security) decide who can read or change what. A visual overview is in `requirements/docs/Olie_Films_Architecture.html`.

**How video playback works:** the video bucket is private. When a visitor presses play, the page asks `play-url` for a link that expires after about an hour, and the browser streams the film in small pieces as it plays. The player has no download button, no right-click menu and no picture-in-picture. This stops casual saving and link sharing. It cannot stop screen recording, and a technical user could still save the file during the hour the link is valid.

## 2. Accounts and information to collect

**Accounts (all with the client's email):**

| Account | Used for | Link |
|---|---|---|
| Supabase | Database, files, login, function | supabase.com |
| Cloudflare | Hosting the website | cloudflare.com |
| GitHub | Holding the code (Cloudflare builds from it) | github.com |

**Information and files from the client:**

- Owner email address(es) for the dashboard login.
- Domain name, if they have or want one (the domain itself is not free).
- Logo, thumbnails/posters for each film, and a photo for each team member.
- Films: MP4 files, prepared as in section 5.
- Contact details: email, phone, social handles, GST number, address.

## 3. Prepare the code

1. Install **Node.js 20.19 or newer** (the demo used Node 24). Check with `node -v`.
2. Get the code: clone the repository, or use the client's copy.

   ```powershell
   git clone https://github.com/<owner>/client-website.git
   cd client-website
   git checkout dev
   npm install
   ```

3. Do **not** create `.env` yet. You will fill it in at step 4.7.

Project layout (what each part does):

| Path | Purpose |
|---|---|
| `src/pages/Home.jsx` | The public single-page site |
| `src/pages/Admin.jsx` | Owner dashboard (films, people, site text) |
| `src/components/FilmPlayer.jsx` | Play button and protected video player |
| `src/components/ManageList.jsx` | Add, edit, reorder, delete list used by Films and People |
| `src/lib/` | Supabase client, login, data loading, uploads, video links |
| `supabase/schema.sql` | Creates tables, buckets and security rules |
| `supabase/functions/play-url/index.ts` | The expiring-link function |
| `wrangler.jsonc` | Tells Cloudflare to serve `dist/` and keep `/admin` working on refresh |
| `.env.example` | Template for the two public keys |

## 4. Set up Supabase

### 4.1 Create the project

1. Sign in at [supabase.com/dashboard](https://supabase.com/dashboard) with the client's email and choose **New project**.
2. Fill in the form:

   | Field | What to choose |
   |---|---|
   | Organization | The client's (Free plan). |
   | GitHub (optional) | Leave empty. |
   | Project name | `olie-films` (lowercase, hyphen). It can be renamed later. |
   | Database password | Click **Generate a password**, press **Copy**, and store it in a password manager. It cannot be viewed again. The app never uses it. |
   | Region | **South Asia (Mumbai)**. In the form open **Need a specific region?** and pick it, because the default *Asia-Pacific* is a broad group. **It cannot be changed later.** |
   | Enable Data API | **Keep ticked.** The website uses it. |
   | Grant API access to new tables automatically | Either is fine. `schema.sql` grants access explicitly, so leaving it unticked is safe. |
   | Enable RLS on new tables automatically | **Tick it.** A safety net for any table added later. |
   | Advanced configuration | Leave the defaults. |

3. Click **Create new project** and wait about two minutes. The dashboard should say **Healthy**.

### 4.2 Copy the two public values

1. Click the green **Connect** button at the top (or open **Project Settings → API Keys**).
2. If it shows a framework like *Next.js*, ignore that. This project is React + Vite, and you only need two values:
   - the **Project URL** (`https://<project-ref>.supabase.co`)
   - the **publishable** key (starts with `sb_publishable_`), or the legacy **anon** key
3. Never use the **secret** or **service_role** key anywhere in this project.

### 4.3 Create the tables, buckets and security rules

1. Open **SQL Editor → New query**.
2. Paste the whole of `supabase/schema.sql` and press **Run**. If it warns about "destructive operations", that is the `drop policy if exists` lines, so confirm.
3. Expect **Success. No rows returned.**
4. Check the result:
   - **Table Editor** shows `films`, `people`, `admins` and `site_settings`. `site_settings` has one row of starting text.
   - **Storage** shows three buckets: `film-thumbnails` and `people-images` (marked **PUBLIC**) and `film-videos` (**not** public), with limits 5 MB, 5 MB and 50 MB.

The script is safe to run again. It also states table permissions explicitly, which matters when "Grant API access to new tables automatically" is off.

### 4.4 Create the owner login

1. Open **Authentication → Users → Add user → Create new user**.
2. Enter the owner's email and a strong password, and tick **Auto Confirm User**. Repeat for each person who should manage the site.
3. Open **Authentication → Sign In / Providers** and turn **off** *Allow new users to sign up*, then save. This stops strangers creating accounts.
4. Make the user(s) an owner. In **SQL Editor → New query** (not on top of the old script), run this with the **exact** email:

   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'owner@clientdomain.com';
   ```

   For several owners:

   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email in ('owner1@example.com', 'owner2@example.com');
   ```

5. **Verify it.** Run `select * from public.admins;`. It must show one row per owner. If it shows **0 rows**, the email didn't match, so run `select id, email, email_confirmed_at from auth.users;`, copy the email exactly and repeat the insert. With zero rows the dashboard says "not authorised".

A user who signs in but is not in `admins` can only see "not authorised" and cannot change anything.

### 4.5 Deploy the `play-url` function

Use the dashboard (no tools to install):

1. Open **Edge Functions → Deploy a new function → Via Editor**.
2. The editor opens with a sample template named `dynamic-task`. Select all the sample code (Ctrl+A) and delete it.
3. Paste the whole of `supabase/functions/play-url/index.ts`.
4. Change **Function name** to exactly **`play-url`** (lowercase, hyphen). The name is part of the URL.
5. Click **Deploy function**.
6. Open the function's **Settings**. The toggle **Verify JWT with legacy secret** may be on. In the demo the function worked either way, but the dashboard recommends **off** for a public function, so turn it off and save.

**Test it.** In PowerShell, replacing the two placeholders. A made-up film id should return **404 "Video not found"**, which proves the function is live and reaches the database. A bad id should return **400 "Invalid film"**.

```powershell
Invoke-RestMethod -Method Post `
  -Uri "https://YOUR_PROJECT_REF.supabase.co/functions/v1/play-url" `
  -Headers @{ apikey = "YOUR_PUBLISHABLE_KEY" } `
  -ContentType "application/json" `
  -Body '{"filmId":"11111111-1111-4111-8111-111111111111"}'
```

(PowerShell shows a 404 as an error message, which is expected here.)

Alternative using the CLI: `npx supabase login`, `npx supabase link --project-ref YOUR_PROJECT_REF`, then `npx supabase functions deploy play-url --no-verify-jwt`. If it asks for Docker, use the dashboard method instead.

### 4.6 (Optional) Restrict the function to the real website

After the site is live, set the secret `SITE_ORIGIN` to the site address (for example `https://www.oliefilms.com`) under **Edge Functions → Secrets**, or run `npx supabase secrets set SITE_ORIGIN=https://www.oliefilms.com`. Then only that website can request video links from the browser. Without it, the function accepts requests from any website.

### 4.7 Connect the code

1. Copy `.env.example` to a new file named `.env` in the project root. It is git-ignored, so it is never committed.
2. Fill in the two values from step 4.2:

   ```
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_ANON_KEY=sb_publishable_...
   ```

   The publishable key goes in `VITE_SUPABASE_ANON_KEY`. The variable name is just a label, and the code accepts either key type.
3. No quotes and no spaces around the `=`.

## 5. Prepare the films

The free Supabase plan limits each file to **50 MB**, with about 1 GB of total storage and about 5 GB of bandwidth a month. Films also have to start playing quickly, so prepare each one like this:

- **Format:** MP4, H.264 video, AAC audio. WebM also works.
- **Web optimized:** this puts the file's index at the start, so playback starts in a second or two and skipping around works.
- **Size:** under 50 MB. Roughly, a 10 minute film fits at about 480p–540p, and a 5 minute film at about 720p.

**Option 1: HandBrake (free, point and click).** Format MP4, tick **Web optimized**, video encoder **H.264**, quality around RF 24–28 (higher number is smaller), audio AAC 128 kbps. Check the file size, and raise the RF number if it is over 50 MB.

**Option 2: ffmpeg (command line).** Standard commands, not run during this setup, so test them once:

```powershell
ffmpeg -i input.mov -c:v libx264 -preset slow -b:v 1000k -maxrate 1200k -bufsize 2400k -vf "scale=-2:720" -c:a aac -b:a 128k -movflags +faststart output.mp4
```

Pick the video bitrate from the length so the file stays under 50 MB (aim for about 45 MB to be safe):

| Film length | Total bitrate to aim for | Example `-b:v` (plus 128k audio) |
|---|---|---|
| 3 minutes | about 2000 kbps | `1800k` |
| 5 minutes | about 1200 kbps | `1000k` |
| 10 minutes | about 600 kbps | `450k` (use `scale=-2:480`) |

Thumbnails: JPG, PNG or WebP. The dashboard resizes them in the browser and stores them as WebP. Both a portrait poster and a landscape still work.

## 6. Run and test locally

1. `npm run dev`, then open `http://localhost:5173/`. The About, Contact, address and GST text should appear (it comes from the database). People and Films show "coming soon".
2. Open `http://localhost:5173/admin` and sign in with an owner email.
3. **Films tab → + Add film:** title, optional description, a thumbnail and a video. Save and wait for the progress bar to finish.
4. **People tab → + Add person:** name, optional role, and a photo.
5. **Site text tab:** edit the tagline, About text, contact details and so on.
6. On the home page, press the play button on the film. Check that:
   - Before you press it, the video box shows a soft blurred copy of the thumbnail (never an empty black box).
   - The film opens in **fullscreen** and starts within a second or two. Dragging the progress bar skips ahead.
   - To leave fullscreen, press Esc or the player's own fullscreen button (on a phone, use the phone's usual gesture or the player's Done button). The film **keeps playing inline** in its box. There is deliberately no custom Back button, because the player's native controls are the standard way to exit.
   - There is no download button and no "Save video as" on right-click.
   - The thumbnail and the video box are the same size. On a phone-sized window they stack, with ← → arrows below.
   - On an iPhone, fullscreen uses the phone's own video player, and the film continues inline afterwards. Test this on a real iPhone, because it could not be tested during the demo.
7. Check privacy: in Supabase **Storage → film-videos** copy the file name and open `https://YOUR_PROJECT_REF.supabase.co/storage/v1/object/public/film-videos/<file-name>`. It must show an error, because the bucket is private.

## 7. Host the website on Cloudflare

The built website is only static files, so any static host works. Cloudflare is used here because it is free for commercial sites and the config is already in the repository (`wrangler.jsonc`).

### 7.1 Put the code on GitHub

Cloudflare builds from a GitHub repository, so commit and push the code. `.env` is git-ignored and must stay out of the repository. If the repository is public, anything committed is public, so keep client files (such as `requirements/`) out.

### 7.2 Create the Cloudflare project

1. Sign in at cloudflare.com, then go to **Workers & Pages → Create → Connect to Git** and pick the repository.
2. On **Set up your application**:

   | Field | Value |
   |---|---|
   | Project name | `olie-films` (lowercase, hyphens only) |
   | Build command | `npm run build` |
   | Deploy command | `npx wrangler deploy` (leave as is) |
   | Preview command | Leave the default |
   | Enable Preview builds | Leave on |
   | Protect with Cloudflare Access | Leave **off**, otherwise visitors must log in |
   | Advanced settings → Path | `/` (leave) |
   | Advanced settings → **Build variables** | `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with the same values as `.env` |

3. Variables must be **build** variables, because Vite bakes them into the site at build time. Add them in the **Advanced settings** area. If the fields do not accept typing, see the troubleshooting table.
4. Click **Deploy**.

### 7.3 Choose the right branch

Cloudflare builds the repository's default branch, usually `main`. If `main` has no code (the demo's `main` only had the initial commit), the build fails with `Could not read package.json`. Fix it under **Settings → Build → Branch control**: set the production branch to the branch that holds the code (`dev` for the demo), then retry the deployment or push a small commit. Once the code is merged into `main`, set it back to `main`.

### 7.4 Check the live site

A healthy build log shows `npm run build` finishing with `✓ built in …`, then `npx wrangler deploy` reading the `dist` files and printing a `.workers.dev` link. Open the link and check:

- The page shows the real About and Contact text. If it says *Connect Supabase to load content*, the build variables were not picked up. Check they are **Build** variables and retry the deployment.
- `/admin` still loads after a refresh (no 404) and you can sign in.
- A film plays.

### 7.5 Custom domain

In the Cloudflare project open **Settings → Domains & Routes** (or **Custom domains**) and add the client's domain. HTTPS is automatic and free. The domain itself is paid and billed by whoever the client buys it from. Afterwards set `SITE_ORIGIN` (section 4.6) to the final address.

## 8. Going live, handover, and moving from the demo to the client

### 8.1 Moving from the demo project to the client's

The demo ran on the developer's accounts. For the client, repeat sections 4 and 7 with the client's email. What changes:

| Item | Action |
|---|---|
| Supabase project | Create a new one under the client's account (section 4). The URL and key will be different. |
| Tables, buckets, rules | Run `schema.sql` again in the new project. |
| Owner login | Create the client's user and register it in `admins`. |
| `play-url` function | Deploy again in the new project. |
| Local `.env` | Replace with the new URL and key. |
| Cloudflare build variables | Update both to the new values, then retry the deployment. |
| Films, people, photos | These do **not** carry over. Re-upload them in the new dashboard. |
| Demo project | Delete it when it is no longer needed (Supabase **Project Settings → General → Delete project**), and remove the demo users. |

### 8.2 Handover checklist

1. The client signs in at `/admin` with their own email and sets their own password.
2. Remove the developer from `admins` if the client wants sole control:

   ```sql
   delete from public.admins
   where user_id = (select id from auth.users where email = 'developer@example.com');
   ```

3. Give the client a short owner guide:
   - Add a film: thumbnail plus an MP4 under 50 MB, exported as **Web optimized**.
   - Add or edit people and the site text.
   - Use ↑ ↓ in the dashboard to reorder.
4. Tell the client about the free plan limits (section 9) so they are not surprised.
5. Share where the accounts are (Supabase, Cloudflare, GitHub, domain) and who holds each login.

### 8.3 Keeping the free project awake

Supabase free projects pause after about a week with no activity. A visit to the site every few days prevents it. A scheduled ping would also work, and upgrading the plan removes the risk.

## 9. Limits to be aware of

Approximate; confirm on Supabase's pricing page before promising anything to the client.

| Item | Free plan |
|---|---|
| Single file | 50 MB |
| Total file storage | 1 GB (about 20 films at 50 MB) |
| Monthly bandwidth | About 5 GB (about 100 full views of a 50 MB film) |
| Database | 500 MB |
| Inactivity | Project pauses after about 1 week unused |

Ten people watching at once is fine, because each stream is only a fraction of a megabit per second. Bandwidth, not simultaneous viewers, is the real limit. Nothing downloads until a visitor presses play. For longer films or more traffic, a paid Supabase plan (about $25 a month) raises all of these. For stronger protection than expiring links (video split into encrypted pieces), a paid streaming service such as Cloudflare Stream would be needed.

## 10. Naming conventions

The code uses these names, so create them exactly as written.

| Thing | Convention | Names used here |
|---|---|---|
| Supabase project | lowercase, hyphens (free to choose) | `olie-films` |
| Tables | lowercase `snake_case` | `films`, `people`, `admins`, `site_settings` (single row) |
| Columns | lowercase `snake_case`; file columns end in `_path` | `sort_order`, `thumbnail_path`, `video_path`, `image_path` |
| Storage buckets | lowercase, hyphens, named by content | `film-videos`, `film-thumbnails`, `people-images` |
| Uploaded files | random id plus extension | `3f2a….webp`, `9b1c….mp4` |
| Edge Function | lowercase, hyphens, verb-noun | `play-url` |
| Environment variables | `UPPER_SNAKE_CASE`; browser-visible ones start with `VITE_` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_MAX_VIDEO_MB` |
| Cloudflare project | lowercase, hyphens | `olie-films` |

## 11. Troubleshooting

Problems we actually hit during the demo are marked with *.

| Problem | Likely cause and fix |
|---|---|
| *Site loads but shows "permission denied for table …" | The permission lines in `schema.sql` did not run. Re-run the whole file. |
| *Dashboard says "not authorised" | The owner is not in `admins`. Run `select * from public.admins;`. If it is empty, check the email with `select id, email from auth.users;` and redo the insert (section 4.4). |
| Sign in fails with the right password | The user was not created with **Auto Confirm User**. Check `email_confirmed_at` in `auth.users`, or recreate the user. |
| *Cloudflare build fails with `Could not read package.json` | Cloudflare built a branch with no code (usually `main`). Set the production branch (section 7.3) and retry. |
| *Cloudflare "Variable name" field will not accept typing | Reload and reopen Advanced settings, try a browser without extensions (password managers can interfere), and fill in the API token name above it first. Or deploy first and add the variables later under **Settings → Variables and secrets** as **Build** variables, then retry the deployment. |
| Page says "Connect Supabase to load content" | The two `VITE_` values are missing at build time. Add them as Cloudflare **Build** variables and retry the deployment. Locally, check `.env`. |
| Upload fails with "exceeded the maximum allowed size" | The video is over 50 MB. Compress it. Also check **Storage → Settings** for the global limit. |
| "new row violates row-level security" when uploading | Not signed in as an owner, or the owner is not in `admins`. |
| Pressing play shows "Could not load the video" | The `play-url` function is not deployed, or the film has no video. Test it with the command in section 4.5. |
| The film starts slowly or cannot be skipped | The MP4 is not **Web optimized**. Re-export it (section 5). |
| Playback stops after a long pause | The link lasts about an hour. Press play again and it resumes from where it stopped. |
| `/admin` shows a 404 after refresh | `wrangler.jsonc` was not deployed, or the host is not Cloudflare. On other hosts add a rewrite from `/*` to `/index.html`. |
| Thumbnail looks small in its box | A portrait poster is shown whole, centred on a blurred copy of itself. This is intentional so nothing gets cropped. |
| `git push` fails with "Could not resolve host" | Temporary network problem. Retry. |

## 12. Security notes

- The **publishable / anon** key is meant to be public. Anyone can see it in the website's code. Protection comes from the database rules, not from hiding the key.
- Never put the **secret** or **service_role** key in `.env`, in the repository, or in Cloudflare build variables. It bypasses every rule.
- Keep sign-ups disabled. Only people you add (and list in `admins`) can manage the site.
- `.env` must stay out of Git. It is ignored by `.gitignore`.
- Store the database password, owner passwords and account logins in a password manager and hand them to the client securely.
