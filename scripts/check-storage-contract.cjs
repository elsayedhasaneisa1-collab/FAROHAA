/* Local-only integration/contract test. Requires a running local PostgreSQL and
 * `npm run build` first. Creates/drops ONLY its own temporary DB, runs a disposable
 * Next server and a mock Storage HTTP server, and closes both in finally.
 * This is NOT a claim of testing an actual Supabase cloud project.
 * Run: node scripts/check-storage-contract.cjs
 */
require('dotenv').config({ quiet: true });
const fs = require('node:fs');
const http = require('node:http');
const crypto = require('node:crypto');
const { execFileSync, spawn } = require('node:child_process');
const sharp = require('sharp');

const local = new URL(process.env.DATABASE_URL || 'postgresql://postgres:postgres@127.0.0.1:5432/app_db');
if (!['127.0.0.1', 'localhost'].includes(local.hostname)) throw new Error('Refusing to run QA against a non-local PostgreSQL host.');
const qaName = `farohaa_storage_contract_${Date.now()}`;
const adminUrl = new URL(local); adminUrl.pathname = '/postgres';
const qaUrl = new URL(local); qaUrl.pathname = '/' + qaName;
const q = (url, input) => execFileSync('psql', [String(url), '-tA', '-v', 'ON_ERROR_STOP=1'], { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const manifest = JSON.parse(fs.readFileSync('.next/server/server-reference-manifest.json', 'utf8'));
const aid = name => Object.entries(manifest.node || {}).find(([, value]) => value.exportedName === name)?.[0];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const SECRET = 'storage-contract-test-key-not-a-real-credential';
const objects = new Map();
let bucket = null, uploads = 0, signs = 0, deletes = 0, child = null, dbCreated = false, assertions = 0;
const serverLogs = [];
function check(label, ok) { if (!ok) throw new Error(label); assertions++; console.log('PASS', label); }
function json(res, status, value) { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(value)); }

const mock = http.createServer(async (req, res) => {
  try {
    if (req.headers.authorization !== `Bearer ${SECRET}` && !req.url.includes('?token=contract')) return json(res, 401, { message: 'Unauthorized' });
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    if (req.method === 'GET' && pathname.startsWith('/storage/v1/bucket/')) return json(res, bucket ? 200 : 404, bucket || { statusCode: '404', message: 'Bucket not found' });
    if (req.method === 'POST' && pathname === '/storage/v1/bucket') {
      const data = JSON.parse(body); bucket = { ...data, id: data.id || data.name, name: data.id || data.name, public: data.public, allowed_mime_types: data.allowedMimeTypes };
      return json(res, 200, { name: bucket.name });
    }
    if (req.method === 'POST' && pathname.startsWith('/storage/v1/object/sign/')) {
      signs++; const key = pathname.slice('/storage/v1/object/sign/'.length);
      if (!objects.has(key)) return json(res, 404, { message: 'Object not found' });
      return json(res, 200, { signedURL: `/object/sign/${key}?token=contract` });
    }
    if (req.method === 'GET' && pathname.startsWith('/storage/v1/object/sign/')) {
      const data = objects.get(pathname.slice('/storage/v1/object/sign/'.length));
      if (!data) return json(res, 404, { message: 'Not found' });
      res.writeHead(200, { 'Content-Type': 'image/webp' }); return res.end(data);
    }
    if (req.method === 'DELETE' && pathname.startsWith('/storage/v1/object/')) {
      const bucketName = pathname.slice('/storage/v1/object/'.length); const data = JSON.parse(body);
      for (const key of data.prefixes || []) { objects.delete(bucketName + '/' + key); deletes++; }
      return json(res, 200, []);
    }
    if (req.method === 'POST' && pathname.startsWith('/storage/v1/object/')) {
      const key = pathname.slice('/storage/v1/object/'.length);
      if (objects.has(key)) return json(res, 409, { statusCode: '409', message: 'The resource already exists', error: 'Duplicate' });
      check('Storage receives WebP MIME, not raw originals', req.headers['content-type'] === 'image/webp');
      objects.set(key, body); uploads++; return json(res, 200, { Key: key, Id: crypto.randomUUID() });
    }
    return json(res, 404, { message: 'Unknown contract endpoint' });
  } catch (error) { json(res, 500, { message: error.message }); }
});

async function image(seed = 1) {
  const w = 2100, h = 1300, bytes = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3; bytes[i] = (x * y * seed) % 256; bytes[i + 1] = (x * 7 + y * 11 + seed) % 256; bytes[i + 2] = (((x >> 4) ^ (y >> 4)) * 13 + seed) % 256;
  }
  return sharp(bytes, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
}

(async () => {
  q(adminUrl, `CREATE DATABASE "${qaName}";`); dbCreated = true;
  const schema = execFileSync('pg_dump', ['--schema-only', '--no-owner', '--no-privileges', String(local)], { encoding: 'utf8' });
  q(qaUrl, schema);
  q(qaUrl, `ALTER TABLE public.media_assets DROP CONSTRAINT IF EXISTS media_assets_provider_check;
    ALTER TABLE public.media_assets ADD CONSTRAINT media_assets_provider_check CHECK(provider IN ('catbox','external','legacy_local'));
    ALTER TABLE public.gifts ADD CONSTRAINT qa_template_fk FOREIGN KEY(template) REFERENCES public.templates(id);`);
  await new Promise(resolve => mock.listen(0, '127.0.0.1', resolve));
  const storageBase = `http://127.0.0.1:${mock.address().port}`;
  const base = 'http://127.0.0.1:3097';
  child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '3097'], {
    env: { ...process.env, DATABASE_URL: String(qaUrl), SUPABASE_DB_URL: '', SUPABASE_URL: storageBase, SUPABASE_SERVICE_ROLE_KEY: SECRET, SUPABASE_STORAGE_BUCKET: 'farohaa-contract', SUPABASE_AUTH_ENABLED: 'false', GOOGLE_AUTH_ENABLED: 'false', APP_URL: base, STORAGE_USER_MAX_IMAGES: '2', STORAGE_USER_QUOTA_MB: '5', UPLOAD_RATE_LIMIT: '30', NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', data => serverLogs.push(data.toString()));
  let ready = false;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/api/health')).ok) { ready = true; break; } } catch {} await wait(150); }
  check('Disposable Next server ready', ready);
  async function action(name, args, cookie, route = '/dashboard/new') {
    const r = await fetch(base + route, { method: 'POST', headers: { 'Next-Action': aid(name), 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(args) });
    return { text: await r.text(), cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
  }
  async function upload(bytes, cookie, mime = 'image/png', extra = {}) {
    const form = new FormData(); form.append('file', new Blob([bytes], { type: mime }), 'photo.png');
    for (const [key, value] of Object.entries(extra)) form.append(key, value);
    const r = await fetch(base + '/api/upload', { method: 'POST', headers: cookie ? { Cookie: cookie } : {}, body: form });
    return { status: r.status, ...(await r.json()) };
  }
  const a = await action('signUpAction', [{ name: 'سارة اختبار', email: 'storage-a@example.com', password: 'Password123!' }], null, '/signup');
  const b = await action('signUpAction', [{ name: 'منى اختبار', email: 'storage-b@example.com', password: 'Password123!' }], null, '/signup');
  check('Existing email accounts work unchanged', a.text.includes('"ok":true') && b.text.includes('"ok":true'));
  check('QA template table deliberately starts empty', q(qaUrl, 'select count(*) from templates;') === '0');
  const studio = await (await fetch(base + '/dashboard/new', { headers: { Cookie: a.cookie } })).text();
  check('Code catalog visible without any SQL template seed', studio.includes('سحر الكريسماس'));
  const original = await image(1);
  check('Upload needs authentication', (await upload(original, null)).status === 401);
  check('SVG rejected', (await upload(Buffer.from('<svg></svg>'), a.cookie, 'image/svg+xml')).status === 415);
  check('Spoofed PNG rejected by real decoder', (await upload(Buffer.from('this is not a png image'), a.cookie)).status === 415);
  const first = await upload(original, a.cookie);
  check('Compressed Supabase metadata persisted', first.ok && first.provider === 'supabase' && first.url.startsWith('/api/media/'));
  check('Storage bucket created private automatically', bucket && bucket.public === false);
  check('Old provider constraint upgraded automatically', q(qaUrl, "select pg_get_constraintdef(oid) from pg_constraint where conrelid='public.media_assets'::regclass and conname='media_assets_provider_check';").includes('supabase'));
  const stored = [...objects.values()][0]; const meta = await sharp(stored).metadata();
  check('Stored image is WebP at most 1440px without EXIF', meta.format === 'webp' && meta.width <= 1440 && meta.height <= 1440 && !meta.exif);
  check('Compressed smaller than original and below 2MiB', stored.length < original.length && stored.length <= 2 * 1024 * 1024);
  console.log('Compression bytes:', original.length, '->', stored.length);
  const again = await upload(original, a.cookie);
  check('Identical file deduplicated without second remote upload', again.ok && again.id === first.id && again.deduplicated && uploads === 1);
  const ownRead = await fetch(base + first.url, { headers: { Cookie: a.cookie }, redirect: 'manual' });
  check('Owner gets short-lived signed redirect, not proxied file bytes', ownRead.status === 302 && ownRead.headers.get('location').includes('/storage/v1/object/sign/'));
  const signed = await fetch(ownRead.headers.get('location')); check('Signed object actually contains WebP bytes', signed.status === 200 && (await signed.arrayBuffer()).byteLength === stored.length);
  check('Unpublished image hidden from anonymous visitors', (await fetch(base + first.url, { redirect: 'manual' })).status === 404);
  check('Other account cannot preview private upload', (await fetch(base + first.url, { headers: { Cookie: b.cookie }, redirect: 'manual' })).status === 404);
  const other = await upload(original, b.cookie);
  check('Private storage is isolated by account, not cross-user dedup', other.ok && other.id !== first.id && uploads === 2);
  const list = await (await fetch(base + '/api/upload', { headers: { Cookie: b.cookie } })).json();
  check('Image listing cannot see another account images', list.items.length === 1 && list.items[0].id === other.id);
  check('Another account cannot delete image', (await fetch(base + '/api/upload?id=' + first.id, { method: 'DELETE', headers: { Cookie: b.cookie } })).status === 404);
  const created = await action('createGiftAction', [{ template: 'christmas', recipientName: 'ليلى', senderName: 'سارة', occasion: 'الكريسماس', message: 'هدية الاختبار محفوظة في قاعدة منفصلة', surpriseUrl: '', config: { photoUrl: first.url }, status: 'draft' }], a.cookie);
  const giftId = (created.text.match(/"id":"([0-9a-f-]{36})"/) || [])[1];
  check('Gift creation auto-registers template and satisfies FK', Boolean(giftId) && q(qaUrl, "select count(*) from templates where id='christmas';") === '1');
  const future = new Date(Date.now() + 86400000).toISOString();
  await action('updateGiftAction', [giftId, { status: 'published', unlockAt: future }], a.cookie);
  check('Scheduled gift image cannot be read before unlock', (await fetch(base + first.url, { redirect: 'manual' })).status === 404);
  await action('updateGiftAction', [giftId, { unlockAt: '' }], a.cookie);
  check('Published unlocked gift can display referenced image without recipient signup', (await fetch(base + first.url, { redirect: 'manual' })).status === 302);
  const second = await upload(await image(2), a.cookie); check('Second distinct image fits fair-use quota', second.ok);
  const beforeQuota = uploads; const third = await upload(await image(3), a.cookie);
  check('Image quota enforced before remote upload', third.status === 413 && third.code === 'STORAGE_QUOTA' && uploads === beforeQuota);
  const secondKey = q(qaUrl, `select provider_file_key from media_assets where id='${second.id}';`);
  q(qaUrl, `update media_assets set provider_file_key='farohaa-contract/00000000-0000-4000-8000-000000000000/forged.webp' where id='${second.id}';`);
  check('Forged unused object path cannot delete another owner file', (await fetch(base + '/api/upload?id=' + second.id, { method: 'DELETE', headers: { Cookie: a.cookie } })).status === 403 && deletes === 0);
  q(qaUrl, `update media_assets set provider_file_key='${secondKey}' where id='${second.id}';`);
  const beforeSigns = signs;
  q(qaUrl, `update media_assets set provider_file_key='farohaa-contract/00000000-0000-4000-8000-000000000000/forged.webp' where id='${first.id}';`);
  check('Forged object path cannot sign another owner file', (await fetch(base + first.url, { headers: { Cookie: a.cookie }, redirect: 'manual' })).status === 403 && signs === beforeSigns);
  q(qaUrl, `update media_assets set provider_file_key='${[...objects.keys()].find(key => key.includes(q(qaUrl, "select id from users where email='storage-a@example.com';")))}' where id='${first.id}';`);
  check('In-use image deletion blocked', (await fetch(base + '/api/upload?id=' + first.id, { method: 'DELETE', headers: { Cookie: a.cookie } })).status === 409);
  await action('updateGiftAction', [giftId, { config: {} }], a.cookie);
  const del = await fetch(base + '/api/upload?id=' + first.id, { method: 'DELETE', headers: { Cookie: a.cookie } });
  check('Unused owned object removed remotely and metadata soft-deleted', del.status === 200 && deletes === 1 && q(qaUrl, `select status from media_assets where id='${first.id}';`) === 'deleted');
  console.log(`SUMMARY: ${assertions} contract/integration checks passed. This is a mock Storage endpoint, NOT a live Supabase project.`);
})().catch(error => { console.error('CONTRACT TEST FAILED:', error); console.error(serverLogs.slice(-10).join('\n')); process.exitCode = 1; }).finally(async () => {
  if (child) {
    child.kill('SIGTERM'); await wait(500);
    if (child.exitCode === null) child.kill('SIGKILL');
  }
  await new Promise(resolve => mock.close(resolve));
  if (dbCreated) { q(adminUrl, `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='${qaName}';`); q(adminUrl, `DROP DATABASE "${qaName}";`); }
  console.log('Disposable test servers and database cleaned.');
});
