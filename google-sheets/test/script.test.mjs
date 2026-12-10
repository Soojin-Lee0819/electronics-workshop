import fs from 'fs'; import vm from 'vm';
const src = fs.readFileSync(new URL('../Code.gs', import.meta.url), 'utf8');
// --- tiny Google mocks ---
const sheets = {}; const cacheStore = {};
function makeSheet(name) {
  const rows = [];
  const s = { name, rows,
    appendRow: (r) => rows.push(r), getLastRow: () => rows.length,
    getRange: (a, b, c, d) => (typeof a === 'string' ? { setDataValidation(){} } : {
      setFontWeight(){ return this; },
      createTextFinder: (t) => ({ matchEntireCell(){ return this; }, matchCase(){ return this; },
        findNext: () => rows.slice(a - 1, a - 1 + c).some(r => String(r[b - 1]).toLowerCase() === t.toLowerCase()) || null }) }),
    setFrozenRows(){} };
  return s;
}
const ctx = {
  console,
  SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => sheets[n], insertSheet: n => (sheets[n] = makeSheet(n)) }),
    newDataValidation: () => ({ requireValueInList(){ return this; }, build(){ return {}; } }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock(){} }) },
  CacheService: { getScriptCache: () => ({ get: k => cacheStore[k], put: (k, v) => (cacheStore[k] = v) }) },
  ContentService: { createTextOutput: (t) => ({ t, setMimeType(){ return this; } }), MimeType: { JSON: 'json' } },
};
vm.createContext(ctx); vm.runInContext(src, ctx);
const post = (d) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(d) } }).t);
let pass = 0, fail = 0;
const check = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' → ' + JSON.stringify(x))); };
let r;
r = post({ form: 'waitlist', name: 'Soojin Lee', email: 'Soojin@Email.com', source: 'tiktok-ep1' });
check('waitlist saves', r.result === 'ok', r);
check('header row created', sheets['Waitlist'].rows[0][1] === 'Name', sheets['Waitlist'].rows[0]);
check('email stored lowercase', sheets['Waitlist'].rows[1][2] === 'soojin@email.com', sheets['Waitlist'].rows[1]);
r = post({ form: 'waitlist', name: 'Again', email: 'soojin@email.com' });
check('duplicate detected', r.result === 'duplicate', r);
r = post({ form: 'waitlist', name: '', email: 'x' });
check('invalid rejected', r.result === 'error', r);
r = post({ form: 'waitlist', name: '=HYPERLINK("http://evil","click")', email: 'evil@x.com' });
check('formula neutralized', String(sheets['Waitlist'].rows.at(-1)[1]).startsWith("'="), sheets['Waitlist'].rows.at(-1));
r = post({ form: 'waitlist', name: 'x'.repeat(5000), email: 'long@x.com' });
check('long input truncated', sheets['Waitlist'].rows.at(-1)[1].length === 120);
const before = sheets['Waitlist'].rows.length;
r = post({ form: 'waitlist', name: 'Bot', email: 'bot@x.com', company_url: 'spam.com' });
check('honeypot saves nothing', r.result === 'ok' && sheets['Waitlist'].rows.length === before);
r = post({ form: 'partner', brand: 'Acme AI', contact_name: 'Jo', email: 'jo@acme.ai', has_venue: 'yes', budget: '5k_15k', goals: 'Teach kids' });
const p = sheets['Co-hosts & sponsors'].rows[1];
check('partner saves with readable labels', r.result === 'ok' && p[1] === 'New' && p[9] === 'Yes' && p[11] === '$5k–$15k', p);
r = post({ form: 'partner', brand: 'X', contact_name: 'Y', email: 'y@x.co', budget: 'DROP TABLE' });
check('unknown budget stored blank', sheets['Co-hosts & sponsors'].rows.at(-1)[11] === '');
r = post({ form: 'hack' }); check('unknown form rejected', r.result === 'error');
let limited = false;
for (let i = 0; i < 40; i++) { r = post({ form: 'waitlist', name: 'F' + i, email: `f${i}@x.com` }); if (r.result === 'rate_limited') { limited = true; break; } }
check('flood guard kicks in', limited);
console.log(`\n${pass} passed, ${fail} failed`);
