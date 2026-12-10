# Go live with Google Sheets + Cloudflare Pages (free, ~15 minutes)

Sign-ups land in a Google Sheet that only you two can open. The website is hosted for free on Cloudflare Pages.

```
Visitor fills form  ──►  your Apps Script (write-only)  ──►  Google Sheet (private, shared with 2 organizers)
        ▲
   Cloudflare Pages URL (free)
```

## 1. Create the sheet (2 min)
1. Go to [sheets.new](https://sheets.new) and name it **Electronics 101 sign-ups**.
2. Click **Share** and add your co-organizer as **Editor**. Leave "General access" set to **Restricted**. Never set it to "Anyone with the link".

## 2. Add the script (5 min)
1. In the sheet, open **Extensions → Apps Script**.
2. Delete the sample code. Paste in everything from [`Code.gs`](Code.gs) and click **Save** (💾).
3. Click **Deploy → New deployment**. Click the ⚙️ next to "Select type" and choose **Web app**.
   - Description: `Electronics 101 sign-ups`
   - **Execute as: Me**
   - **Who has access: Anyone** (this lets visitors *send* a sign-up. It does **not** let them see the sheet.)
4. Click **Deploy → Authorize access**, then pick your Google account.
   - Google will warn "Google hasn't verified this app". That's normal for your own script: click **Advanced → Go to … (unsafe) → Allow**.
5. Copy the **Web app URL**. It looks like `https://script.google.com/macros/s/AKfy…/exec`.

Google will list two permissions: *see and edit this spreadsheet* and *send email as you*. The second one is for the sign-up notifications.

The **Waitlist** and **Co-hosts & sponsors** tabs are created automatically on the first sign-up.

### Email notifications
New sign-ups email **soojinmedia@gmail.com** and **genzbestie@gmail.com** by default. To change this, open the sheet's **Settings** tab. You never need to touch the code:

| Setting | Value |
|---|---|
| Send emails to | comma-separated emails; leave empty to stop all emails |
| Email me for each waitlist sign-up | Yes / No |
| Email me for each co-host / sponsor inquiry | Yes / No |

Changes apply to the very next sign-up. Free Gmail lets scripts email about 100 recipients a day. If that runs out, waitlist emails pause, but sign-ups are **still saved**.

## 3. Connect the site (1 min)
Open `config.js` in the repo and paste the URL:
```js
GOOGLE_SCRIPT_URL: "https://script.google.com/macros/s/AKfy…/exec",
```
Commit and push to `main`.

## 4. Put it online with Cloudflare Pages (free, private repo OK, 5 min)
Cloudflare Pages deploys a **private** repo whenever **either** organizer pushes, at no cost. Vercel's free plan blocks pushes from a second person on private repos.

1. Sign up at [dash.cloudflare.com](https://dash.cloudflare.com/sign-up). The free plan is enough.
2. Go to **Workers & Pages → Create → Pages → Import an existing Git repository**. Connect GitHub and allow access to **electronics-workshop**.
3. Fill in the build settings:
   - Framework preset: **None**
   - Build command: *(leave empty)*
   - Build output directory: **/**
4. Click **Save and Deploy**. You get a link like **`electronics-workshop.pages.dev`**.
5. From now on, every push to `main` by either of you goes live in about a minute. Pushes to other branches and pull requests get their own preview link.

Security headers are in `_headers`, which Cloudflare reads automatically. (`vercel.json` does the same job if you ever host on Vercel.)

## 5. Test it
1. On your phone, open the URL and join the waitlist. Within a few seconds a row should appear in the **Waitlist** tab.
2. Submit the same email again. You should see "You're already signed up 💚" and no new row.
3. Submit the co-host form. A row appears in **Co-hosts & sponsors** with Status **New**. Use the Status dropdown to track it.

## Links for your videos
```
https://YOUR-SITE.pages.dev/?src=tiktok-ep1#attend      ← straight to the waitlist form
https://YOUR-SITE.pages.dev/?src=ig-launch#partner      ← straight to the co-host form
```
The `src` value appears in the **Source** column.

## Keeping it safe
- **Turn on 2-Step Verification** on both Google accounts: [myaccount.google.com/security](https://myaccount.google.com/security). Your Google login is now what protects the list.
- Keep the sheet's sharing set to **Restricted**, with just the two of you.
- What the script does to protect you:
  - It only adds rows. Visitors can't read anything.
  - It checks for a valid email and caps every field's length.
  - It blocks duplicate emails and catches basic bots with a hidden honeypot field.
  - It caps total submissions at 30 per minute.
  - Anything starting with `=` is saved as plain text, so nobody can inject spreadsheet formulas.
- Spam: there's no per-person rate limit, so someone determined could add junk rows. Just delete them. If it becomes a real problem, switch to the Supabase option in the main README, which limits each network.

## Changing the script later
After editing `Code.gs` in Apps Script, go to **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**. The URL stays the same.

## Limits (free)
Free Google accounts have daily Apps Script quotas ([list](https://developers.google.com/apps-script/guides/services/quotas)) that are far above what a workshop waitlist needs. A Google Sheet holds up to 10 million cells.
