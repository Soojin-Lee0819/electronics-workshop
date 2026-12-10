# Electronics 101: workshop sign-ups

A simple, mobile-friendly sign-up site for the **Electronics 101** video series. At the end of each video, the call to action links here. Visitors can:

- **🎟️ "I'm interested in attending a workshop"**: joins the waitlist with just name + email
- **🤝 "I'm interested in co-hosting"**: brand, contact, timing, venue, budget, target audience, goals

To swap or add photos, drop them in `images/` (the home photo is `images/hero.jpg`).

Sign-ups are saved in **Supabase** (Postgres). Both organizers see them on a private **`/admin`** dashboard, where you can search, export CSVs, and track co-host leads (New → Contacted → In talks → Confirmed).

```
index.html   public sign-up page          admin.html / admin.js / admin.css   organizer dashboard
app.js       form logic                   supabase/schema.sql                 database + security rules
styles.css   look & feel                  config.js                           ← the only file you edit
```

No build step and no framework: it's plain HTML, CSS and JS.

---

## Setup (about 15 minutes)

### 1. Create the database
1. Go to [supabase.com](https://supabase.com) and create a free project.
2. Open **`supabase/schema.sql`**. Near the top, **replace the two example emails with both organizers' real emails** (lowercase).
3. In Supabase, go to **SQL Editor → New query**, paste the whole file, and click **Run**.

### 2. Lock down logins
In **Authentication**:
- **Sign In / Providers → Email**: turn **off** "Allow new users to sign up". This way nobody can create an account on their own.
- **Users → Invite user**: invite both organizer emails.
- **URL Configuration**: set **Site URL** to your live site (e.g. `https://electronics101.vercel.app`) and add `https://YOUR-SITE/admin` under **Redirect URLs**.

### 3. Connect the site
In **Project Settings → API** (or **API Keys**), copy the **Project URL** and the **anon / publishable** key into `config.js`. Fill in your socials while you're there. Then commit and push.

> ✅ The anon key is meant to be public. ❌ **Never** put the `service_role` / secret key in this repo.

### 4. Deploy (free)
**Vercel** (recommended): go to [vercel.com/new](https://vercel.com/new) and import this GitHub repo. Framework preset: **Other**. Click Deploy. Every push to `main` then redeploys automatically. `vercel.json` adds security headers.
(Netlify or Cloudflare Pages work the same way. GitHub Pages works too, but without the extra headers.)

### 5. Test it
Open the site, sign up with your own email, then go to `/admin`. Log in with the magic link and check that you can see the sign-up.

---

## Using it

**Links for your videos**: link straight to a form and tag which video sent people:

```
https://YOUR-SITE/?src=tiktok-ep1#attend
https://YOUR-SITE/?src=ig-launch#partner
```

The `src` value appears in the **Source** column, so you can see which video converts best.

**Adding/removing an organizer**: Supabase → Table Editor → `organizers`. Add or delete the email there, then invite them under Authentication → Users.

**Emailing everyone**: on `/admin`, use **Download CSV** and import the file into Mailchimp, Beehiiv, Kit, Luma, etc.

Running it locally: `python3 -m http.server 8000` and open http://localhost:8000. If `config.js` has no keys, the site runs in **demo mode**: forms work, but nothing is saved.

---

## How the data is protected

| Who | Can do |
|---|---|
| Anyone on the internet (anon key) | **Insert** a sign-up. Cannot read, edit or delete anything, including their own row. |
| Logged-in user who isn't an organizer | Nothing |
| Organizers (email in `organizers` table) | Read all sign-ups, update partner status/notes, delete rows |

- **Row Level Security** is enabled on every table, with column-level grants. The public can only fill the user-facing columns and can't set `status`, for example.
- Every field has a length limit and email-format checks in the database, not just in the browser.
- Each email can only sign up once (case-insensitive). Repeat sign-ups get a friendly "you're already on the list" message.
- The admin login is a passwordless magic link with `shouldCreateUser: false`, and public sign-ups are turned off in Supabase.
- Form spam: a hidden honeypot field catches basic bots. If spam becomes a problem, add [Cloudflare Turnstile](https://supabase.com/docs/guides/auth/auth-captcha) or a Supabase Edge Function with rate limiting.
- The dashboard renders all submitted data as text, never as HTML, and CSV export escapes formula injection.
- Backups: the free Supabase plan does not give you downloadable backups, so use **Download CSV** on `/admin` regularly. Paid plans add automatic daily backups. Also note that free projects pause after about a week with no activity; opening the dashboard wakes them.

**Privacy note:** you're collecting names and emails. Only use them for Electronics 101 updates (that's what the form promises), and delete anyone's data if they ask.
