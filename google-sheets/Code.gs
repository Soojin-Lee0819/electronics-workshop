/**
 * Electronics 101 — sign-ups → Google Sheet
 *
 * Paste this into the sheet's Extensions → Apps Script editor, then
 * Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone).
 * Full steps: google-sheets/SETUP.md
 *
 * Visitors can only SEND a sign-up to this script. They can't read the sheet:
 * only people you share the sheet with (the two organizers) can see it.
 */

const TABS = {
  waitlist: {
    name: 'Waitlist',
    columns: ['Signed up', 'Name', 'Email', 'Source'],
  },
  partner: {
    name: 'Co-hosts & sponsors',
    columns: ['Submitted', 'Status', 'Brand / company', 'Website', 'Contact name', 'Role', 'Email', 'Phone',
              'When', 'Has venue', 'Venue details', 'Budget', 'Target audience', 'Why partner', 'Source', 'Our notes'],
  },
};

// The "Electronics 101 sign-ups" sheet. Works whether this script was opened
// from the sheet (Extensions → Apps Script) or created separately.
const SHEET_ID = '1TyNPd0JgKpoEBukfuXzemYmjyiAHZNBjWiKHzsar0VA';

const STATUS_OPTIONS = ['New', 'Contacted', 'In talks', 'Confirmed', 'Declined'];
const VENUE = { yes: 'Yes', no: 'No', not_sure: 'Not sure' };
const BUDGET = { in_kind: 'In-kind only', under_5k: 'Under $5k', '5k_15k': '$5k–$15k',
                 '15k_50k': '$15k–$50k', '50k_plus': '$50k+', not_sure: 'Not sure' };
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MAX_PER_MINUTE = 30;   // overall flood guard across all visitors

// Email settings live in the sheet's "Settings" tab, so you can change them
// without touching this code. These are only the defaults used to create that tab.
const DEFAULT_NOTIFY = 'soojinmedia@gmail.com, genzbestie@gmail.com';
const SETTINGS_TAB = 'Settings';
// Free Gmail accounts can send to ~100 recipients/day from scripts. Waitlist
// emails pause when the quota runs low (rows are still saved); co-host emails
// keep the last few slots so you never miss a brand.
const KEEP_FOR_PARTNERS = 10;

function doPost(e) {
  let data;
  try { data = JSON.parse(e.postData.contents); } catch (err) { return reply('error', 'Bad request'); }

  // Honeypot: bots fill the hidden field. Pretend it worked, save nothing.
  if (data.company_url) return reply('ok');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return reply('error', 'Busy, try again');
  try {
    if (!underFloodLimit()) return reply('rate_limited');
    if (data.form === 'waitlist') return saveWaitlist(data);
    if (data.form === 'partner') return savePartner(data);
    return reply('error', 'Unknown form');
  } catch (err) {
    console.error(err);
    return reply('error', 'Something went wrong');
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return ContentService.createTextOutput('Electronics 101 sign-up endpoint is running.');
}

function saveWaitlist(d) {
  const name = text(d.name, 120);
  const email = text(d.email, 254).toLowerCase();
  if (!name || !EMAIL_RE.test(email)) return reply('error', 'Name and a valid email are required');

  const sheet = tab('waitlist');
  if (sheet.getLastRow() > 1) {
    const found = sheet.getRange(2, 3, sheet.getLastRow() - 1, 1)
      .createTextFinder(email).matchEntireCell(true).matchCase(false).findNext();
    if (found) return reply('duplicate');
  }
  sheet.appendRow([new Date(), safe(name), safe(email), safe(text(d.source, 100))]);
  notify('waitlist',
    'New waitlist sign-up: ' + name,
    'Name: ' + name + '\nEmail: ' + email + '\nSource: ' + (text(d.source, 100) || '—') +
    '\n\nTotal on the waitlist: ' + (sheet.getLastRow() - 1) + '\n\nSheet: ' + sheetUrl(),
    email);
  return reply('ok');
}

function savePartner(d) {
  const brand = text(d.brand, 160);
  const contact = text(d.contact_name, 120);
  const email = text(d.email, 254).toLowerCase();
  if (!brand || !contact || !EMAIL_RE.test(email)) return reply('error', 'Brand, name and a valid email are required');

  tab('partner').appendRow([
    new Date(), 'New', safe(brand), safe(text(d.website, 300)), safe(contact), safe(text(d.contact_role, 120)),
    safe(email), safe(text(d.phone, 40)), safe(text(d.preferred_dates, 300)),
    VENUE[d.has_venue] || '', safe(text(d.venue_details, 1000)), BUDGET[d.budget] || '',
    safe(text(d.target_audience, 1000)), safe(text(d.goals, 2000)), safe(text(d.source, 100)), '',
  ]);
  const lines = [
    ['Brand / company', brand], ['Website', text(d.website, 300)], ['Contact', contact],
    ['Role', text(d.contact_role, 120)], ['Email', email], ['Phone', text(d.phone, 40)],
    ['When', text(d.preferred_dates, 300)], ['Has venue', VENUE[d.has_venue] || ''],
    ['Venue details', text(d.venue_details, 1000)], ['Budget', BUDGET[d.budget] || ''],
    ['Target audience', text(d.target_audience, 1000)], ['Why partner', text(d.goals, 2000)],
    ['Source', text(d.source, 100)],
  ].filter(function (l) { return l[1]; }).map(function (l) { return l[0] + ': ' + l[1]; });
  notify('partner', '🤝 New co-host / sponsor inquiry: ' + brand,
    lines.join('\n') + '\n\nReply to this email to answer them directly.\nSheet: ' + sheetUrl(), email);
  return reply('ok');
}

// Plain-text email (never HTML), so nothing a visitor types can run in your inbox.
function notify(kind, subject, body, replyTo) {
  try {
    const cfg = readSettings();
    if (kind === 'waitlist' && !cfg.waitlistOn) return;
    if (kind === 'partner' && !cfg.partnerOn) return;
    if (!cfg.emails.length) return;
    const left = MailApp.getRemainingDailyQuota();
    const need = cfg.emails.length + (kind === 'waitlist' ? KEEP_FOR_PARTNERS : 0);
    if (left < need) return; // quota low: row is saved, email skipped
    MailApp.sendEmail({
      to: cfg.emails.join(','),
      subject: '[Electronics 101] ' + subject.slice(0, 150),
      body: body,
      replyTo: replyTo,
      name: 'Electronics 101 sign-ups',
    });
  } catch (err) {
    console.error('Email failed (sign-up was still saved): ' + err);
  }
}

// ---------- Settings tab ----------
const SETTING_ROWS = [
  ['Send emails to', DEFAULT_NOTIFY, 'Comma-separated emails. Leave empty to stop all emails.'],
  ['Email me for each waitlist sign-up', 'Yes', 'Yes / No'],
  ['Email me for each co-host / sponsor inquiry', 'Yes', 'Yes / No'],
];

function settingsSheet() {
  const ss = spreadsheet();
  let sh = ss.getSheetByName(SETTINGS_TAB);
  if (!sh) {
    sh = ss.insertSheet(SETTINGS_TAB);
    sh.appendRow(['Setting', 'Value', 'How to use']);
    SETTING_ROWS.forEach(function (r) { sh.appendRow(r); });
    sh.getRange(1, 1, 1, 3).setFontWeight('bold');
    sh.setFrozenRows(1);
    const yesNo = SpreadsheetApp.newDataValidation().requireValueInList(['Yes', 'No'], true).build();
    sh.getRange('B3:B4').setDataValidation(yesNo);
  }
  return sh;
}

function readSettings() {
  const rows = settingsSheet().getRange(2, 1, SETTING_ROWS.length, 2).getValues();
  const val = function (label) {
    const r = rows.filter(function (x) { return String(x[0]).trim() === label; })[0];
    return r ? String(r[1]).trim() : '';
  };
  const emails = val(SETTING_ROWS[0][0]).split(/[\s,;]+/)
    .map(function (e) { return e.trim().toLowerCase(); })
    .filter(function (e) { return EMAIL_RE.test(e); })
    .slice(0, 10);
  return {
    emails: emails,
    waitlistOn: !/^no$/i.test(val(SETTING_ROWS[1][0])),
    partnerOn: !/^no$/i.test(val(SETTING_ROWS[2][0])),
  };
}

// Run once from the editor (select setupSettings ▸ Run) to create the Settings tab.
function setupSettings() {
  settingsSheet();
  console.log('Settings tab ready: ' + JSON.stringify(readSettings()));
}

function spreadsheet() {
  return SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
}

function sheetUrl() {
  return spreadsheet().getUrl();
}

// Run this once from the editor (select testSignup ▸ Run) to check everything:
// it adds a dummy row to each tab and sends both notification emails.
function testSignup() {
  const fake = function (d) { return { postData: { contents: JSON.stringify(d) } }; };
  console.log(doPost(fake({ form: 'waitlist', name: 'Test Person', email: 'test+' + Date.now() + '@example.com', source: 'test' })).getContent());
  console.log(doPost(fake({ form: 'partner', brand: 'Test Brand', contact_name: 'Test Contact', email: 'brand@example.com',
    has_venue: 'yes', venue_details: 'Test loft, 40 people', budget: 'not_sure', goals: 'Just testing', source: 'test' })).getContent());
}

// ---------- helpers ----------
function tab(key) {
  const cfg = TABS[key];
  const ss = spreadsheet();
  let sheet = ss.getSheetByName(cfg.name);
  if (!sheet) {
    sheet = ss.insertSheet(cfg.name);
    sheet.appendRow(cfg.columns);
    sheet.getRange(1, 1, 1, cfg.columns.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
    if (key === 'partner') {
      const rule = SpreadsheetApp.newDataValidation().requireValueInList(STATUS_OPTIONS, true).build();
      sheet.getRange('B2:B').setDataValidation(rule);
    }
  }
  return sheet;
}

function text(v, max) {
  return String(v == null ? '' : v).trim().slice(0, max);
}

// Stop spreadsheet formula injection: text starting with = + - @ is stored as plain text.
function safe(v) {
  return /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
}

function underFloodLimit() {
  const cache = CacheService.getScriptCache();
  const key = 'hits-' + Math.floor(Date.now() / 60000);
  const n = Number(cache.get(key) || 0);
  if (n >= MAX_PER_MINUTE) return false;
  cache.put(key, String(n + 1), 120);
  return true;
}

function reply(result, message) {
  return ContentService.createTextOutput(JSON.stringify({ result: result, message: message || '' }))
    .setMimeType(ContentService.MimeType.JSON);
}
