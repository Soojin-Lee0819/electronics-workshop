# Electronics 101: workshop sign-ups

A simple, mobile-friendly sign-up site for the **Electronics 101** video series. At the end of each video, the call to action links here. Visitors pick one of two buttons:

- **"I'm interested in attending a workshop"**: joins the waitlist with just name and email
- **"I'm interested in co-hosting or sponsoring"**: brand, contact, timing, venue, budget, audience, goals

Sign-ups are saved to a **private Google Sheet** shared only between the two organizers, and the site is hosted free on **Cloudflare Pages** (works with a private repo, and both organizers' pushes deploy automatically).

👉 **To go live, follow [`google-sheets/SETUP.md`](google-sheets/SETUP.md)** (about 15 minutes, $0).

Prefer a real database with per-IP rate limiting and a 2FA admin dashboard? Use **Option B: Supabase** below. The code supports both; whichever you set in `config.js` is used.

```
google-sheets/                   Apps Script + setup guide (default backend)
index.html, app.js, styles.css   public site            admin.html / admin.js / admin.css   organizer dashboard
config.js                        ← the file you edit    supabase/schema.sql                 database + security
images/  fonts/  vendor/         photo, fonts, supabase-js (bundled, no CDN)
supabase/test/                   automated security tests
```

No build step: plain HTML, CSS and JS.

---

## Option B: Supabase instead of Google Sheets (about 20 minutes)

Only needed if you're not using the Google Sheet. Leave `GOOGLE_SCRIPT_URL` empty in `config.js` so the site uses Supabase. Admin dashboard: `/admin.html`.

### 1. Supabase: database
1. Go to [supabase.com](https://supabase.com) and create a project (any region near NYC, e.g. `us-east-1`). Save the database password somewhere safe.
2. Open `supabase/schema.sql`. Near the top, replace the two example emails with **both organizers' real emails** (lowercase).
3. In Supabase, open **SQL Editor → New query**, paste the whole file, and click **Run**. It should say "Success. No rows returned."

### 2. Supabase: lock down logins
In **Authentication**:
- **Sign In / Providers → Email**: turn **off** "Allow new users to sign up". Keep "Confirm email" on.
- **Users → Invite user**: invite both organizer emails.
- **Multi-Factor**: make sure **TOTP (authenticator app)** is enabled. It is by default.
- **URL Configuration**: set **Site URL** to your live URL (e.g. `https://electronics101.vercel.app`), and add `https://YOUR-SITE/admin.html` to **Redirect URLs**.

In **Organization → Settings / your account**: turn on **two-factor login for your Supabase accounts** (both of you). Anyone who can log into the Supabase dashboard can see all the data.

### 3. Connect the site
In **Project Settings → API Keys**, copy:
- **Project URL** → `SUPABASE_URL` in `config.js`
- **Publishable / anon key** → `SUPABASE_ANON_KEY` in `config.js`

Commit and push.

> ✅ The anon key is designed to be public. The database only lets it call `join_waitlist` and `submit_partner`.
> ❌ **Never** put the `service_role` / secret key anywhere in this repo.

### 4. Deploy on Vercel (free)
1. Go to [vercel.com/new](https://vercel.com/new) and sign in with GitHub.
2. Import `electronics-workshop`. Framework preset: **Other**. No build command. Click **Deploy**.
3. You get a URL like `electronics-workshop.vercel.app`. Every push to `main` redeploys automatically.
4. Optional: in Vercel, go to **Settings → Domains** to add your own domain. Then update the Site URL in Supabase (step 2).

`vercel.json` adds strict security headers: a content security policy that only allows your own files and your Supabase project, plus HSTS, no framing, and no caching of the admin page.

### 5. Test it end to end
1. Open the site on your phone and join the waitlist with your email. You should see "You're all set! 🎉".
2. Submit again with the same email. You should see "You're already signed up".
3. Submit a co-host form.
4. On a laptop, go to `/admin.html` and enter your email. Click the login link.
5. **First time only:** scan the QR code with an authenticator app and enter the 6-digit code.
6. You should see both submissions. Change a co-host status to "Contacted" and save.
7. Have the other organizer do steps 4–6 too.

---

## Links for your videos

```
https://YOUR-SITE/?src=tiktok-ep1#attend
https://YOUR-SITE/?src=ig-launch#partner
```

The `src` value appears in the **Source** column, so you can see which video converts best.

---

## How the data is protected

| Who | What they can do |
|---|---|
| Anyone on the internet (public key) | Call `join_waitlist` / `submit_partner` only. **No** access to any table: can't read, list, edit or delete. |
| Logged-in user who isn't an organizer | Nothing (0 rows) |
| Organizer without the 2FA code yet | Nothing (0 rows) until they enter the authenticator code |
| Organizer with 2FA | Read everything, update co-host status/notes, delete rows. Can't change what people submitted, and can't add organizers through the API. |

- **Function-only writes:** the public site can't use the tables directly. Two database functions validate the input and insert one row each.
- **Rate limits:** the database allows 5 waitlist sign-ups per IP per 10 minutes and 3 co-host forms per IP per hour, plus overall hourly caps. It stores a hash of the IP, never the raw IP.
- **Input checks:** every field has length limits and the email format is checked. Each email can join the waitlist once (case-insensitive).
- **Admin login:** one-time email link (no passwords), plus an authenticator-app code. The database itself requires the 2FA level, so a stolen email inbox alone isn't enough.
- **No third-party scripts at runtime:** supabase-js and the fonts are bundled in the repo, and the CSP blocks everything else.
- **Dashboard safety:** submitted text is always shown as text, never as HTML. CSV export escapes spreadsheet formulas.
- A hidden honeypot field filters dumb bots. If spam still gets through, add [Cloudflare Turnstile](https://www.cloudflare.com/products/turnstile/) behind a Supabase Edge Function.

**Run the security tests** (26 checks against a real Postgres engine):
```
cd supabase/test && npm install && npm test
```

**Adding or removing an organizer:** in the Supabase Table Editor, go to `organizers` and add or delete the email. Then invite or remove them under Authentication → Users.

**Lost your authenticator?** The other organizer can go to Supabase → Authentication → Users → your user and remove your MFA factor. You'll set it up again at the next login.

## Free-plan caveats
- **Pausing:** Supabase pauses free projects after about a week of no database activity, and emails you first. While paused, the form won't save. Regular sign-ups keep it awake, and so does opening the dashboard. The Pro plan never pauses.
- **Backups:** the free plan has no backups you can download. Use **Download CSV** on `/admin` regularly. Paid plans add daily backups.

**Privacy:** you're collecting names and emails. Only use them for what the forms promise (workshop updates and partnership follow-ups), and delete someone's data if they ask.
