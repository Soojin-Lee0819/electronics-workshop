import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'fs';
const db = new PGlite({ extensions: { pgcrypto } });
// --- minimal Supabase stand-ins ---
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.jwt() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
`);
let schema = fs.readFileSync(process.argv[2] || new URL("../schema.sql", import.meta.url), "utf8")
  .replace("('organizer.one@example.com'),\n  ('organizer.two@example.com')", "('soojin@test.com'),('cohost@test.com')");
await db.exec(schema);
await db.exec(schema); // re-run must be safe

let pass = 0, fail = 0;
async function as(role, claims, ip, sql) {
  await db.exec(`reset role; select set_config('request.jwt.claims', '${JSON.stringify(claims)}', false);
    select set_config('request.headers', '${JSON.stringify({ 'x-forwarded-for': ip + ', 10.0.0.1' })}', false);
    set role ${role};`);
  try { const r = await db.query(sql); return { rows: r.rows }; }
  catch (e) { return { error: e.message }; }
  finally { await db.exec('reset role'); }
}
function check(name, cond, detail) { cond ? pass++ : fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  → ' + JSON.stringify(detail))); }

const A = 'anon', anon = {};
let r;
r = await as(A, anon, '1.1.1.1', `select public.join_waitlist('Ada', 'Ada@X.com', 'tiktok-ep1') as res`);
check('anon can join waitlist', r.rows?.[0]?.res === 'ok', r);
r = await as(A, anon, '1.1.1.1', `select public.join_waitlist('Ada again', 'ada@x.com') as res`);
check('duplicate email returns duplicate', r.rows?.[0]?.res === 'duplicate', r);
r = await as(A, anon, '1.1.1.1', `select * from public.attendees`);
check('anon cannot read attendees', !!r.error, r);
r = await as(A, anon, '1.1.1.1', `insert into public.attendees(name,email) values ('x','x@y.co')`);
check('anon cannot insert directly', !!r.error, r);
r = await as(A, anon, '1.1.1.1', `delete from public.attendees`);
check('anon cannot delete', !!r.error, r);
r = await as(A, anon, '1.1.1.1', `select * from public.organizers`);
check('anon cannot read organizers', !!r.error, r);
r = await as(A, anon, '1.1.1.1', `select * from private.rate_hits`);
check('anon cannot read rate table', !!r.error, r);
r = await as(A, anon, '1.1.1.1', `select public.am_i_organizer()`);
check('anon cannot call organizer check', !!r.error, r);
r = await as(A, anon, '1.1.1.1', `select private.check_rate_limit('waitlist',1,'1 hour',1)`);
check('anon cannot call rate limiter directly', !!r.error, r);
r = await as(A, anon, '1.1.1.1', `select public.join_waitlist('', 'bad')`);
check('invalid input rejected', !!r.error, r);
r = await as(A, anon, '1.1.1.1', `select public.join_waitlist(repeat('a',500), 'long@x.com')`);
check('oversized name rejected', !!r.error, r);

// rate limit: 5 per 10 min per IP (3 used above incl. failures that rolled back? count)
let limited = false;
for (let i = 0; i < 8; i++) {
  r = await as(A, anon, '2.2.2.2', `select public.join_waitlist('Bot ${i}', 'bot${i}@spam.com') as res`);
  if (r.error?.includes('rate_limited')) { limited = i; break; }
}
check('6th sign-up from one IP is rate limited', limited === 5, { limited });
r = await as(A, anon, '3.3.3.3', `select public.join_waitlist('Real', 'real@person.com') as res`);
check('other IPs still work', r.rows?.[0]?.res === 'ok', r);

r = await as(A, anon, '4.4.4.4', `select public.submit_partner(p_brand => 'Acme AI', p_contact_name => 'Jo', p_email => 'jo@acme.ai', p_has_venue => 'yes', p_budget => '5k_15k') as res`);
check('anon can submit partner', r.rows?.[0]?.res === 'ok', r);
r = await as(A, anon, '4.4.4.4', `select public.submit_partner(p_brand => 'X', p_contact_name => 'Y', p_email => 'y@x.co', p_budget => 'a million') as res`);
check('invalid budget rejected', !!r.error, r);
r = await as(A, anon, '4.4.4.4', `select * from public.partners`);
check('anon cannot read partners', !!r.error, r);

const U = 'authenticated';
const stranger = { email: 'hacker@evil.com', aal: 'aal2', role: 'authenticated' };
r = await as(U, stranger, '5.5.5.5', `select count(*)::int as n from public.attendees`);
check('logged-in non-organizer sees 0 rows', r.rows?.[0]?.n === 0, r);
r = await as(U, stranger, '5.5.5.5', `select public.am_i_organizer() as ok`);
check('non-organizer flagged as not organizer', r.rows?.[0]?.ok === false, r);

const org1 = { email: 'Soojin@test.com', aal: 'aal1', role: 'authenticated' };
r = await as(U, org1, '6.6.6.6', `select count(*)::int as n from public.attendees`);
check('organizer WITHOUT 2FA sees 0 rows', r.rows?.[0]?.n === 0, r);
r = await as(U, org1, '6.6.6.6', `select public.am_i_organizer() as ok`);
check('organizer recognized before 2FA (for UI)', r.rows?.[0]?.ok === true, r);

const org2 = { email: 'soojin@test.com', aal: 'aal2', role: 'authenticated' };
r = await as(U, org2, '6.6.6.6', `select count(*)::int as n from public.attendees`);
check('organizer WITH 2FA sees all sign-ups', r.rows?.[0]?.n >= 5, r);
r = await as(U, org2, '6.6.6.6', `update public.partners set status='contacted', internal_notes='called them' returning status`);
check('organizer can update status/notes', r.rows?.[0]?.status === 'contacted', r);
r = await as(U, org2, '6.6.6.6', `update public.partners set brand='hacked'`);
check('organizer cannot rewrite brand fields', !!r.error, r);
r = await as(U, org2, '6.6.6.6', `insert into public.organizers values ('friend@x.com')`);
check('organizer cannot add organizers via API', !!r.error, r);
r = await as(U, { ...org2, email: 'cohost@test.com' }, '7.7.7.7', `select count(*)::int as n from public.partners`);
check('second organizer sees partners', r.rows?.[0]?.n === 1, r);

const raw = await db.query(`select ip_hash from private.rate_hits limit 1`);
check('raw IPs are not stored', !raw.rows[0].ip_hash.includes('.'), raw.rows);
console.log(`\n${pass} passed, ${fail} failed`);
