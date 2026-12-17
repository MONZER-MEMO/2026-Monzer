// منطق الصفحة كلها — نفس الكود بيشتغل محليًا (server.mjs) وعلى Vercel (api/[...route].mjs)
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from './store.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DATA = process.env.DATA_DIR || path.join(ROOT, 'data');

const PASS = process.env.OWNER_PASSPHRASE || '';
const SECRET = process.env.SESSION_SECRET || PASS || crypto.randomBytes(32).toString('hex');
const OPEN_AT = new Date(process.env.OPEN_AT || '2027-01-01T00:00:00+02:00');

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_TEXT = 1200;
const MIN_TEXT = 5;
const MAX_NAME = 40;
const MAX_TOPIC_CUSTOM = 40;

export const TOPICS = {
  moment: 'موقف عشناه مع بعض',
  prayer: 'دعوة من قلبك',
  know: 'إزاي عرفتني',
  encourage: 'كلمة تشجيع',
  confession: 'اعتراف',
  other: 'حاجة تانية',
};

function topicLabel(note) {
  if (note.topic === 'other' || !note.topic) return note.topic_custom || 'حاجة تانية';
  return TOPICS[note.topic] || 'حاجة تانية';
}

// OWNER_PASS_HASH = "salt:hex" — يسمح بتشغيل الموقع من غير ما الباسورد نفسه يبقى موجود في أي مكان.
const PASS_HASH = (() => {
  const raw = process.env.OWNER_PASS_HASH || '';
  if (raw.includes(':')) {
    const [salt, hex] = raw.split(':');
    return { salt, hash: Buffer.from(hex, 'hex') };
  }
  if (PASS) {
    const salt = 'ny-2027-static-salt';
    return { salt, hash: crypto.scryptSync(PASS, salt, 32) };
  }
  return null;
})();
const store = createStore({ dataDir: DATA });

const sessions = new Map();
const loginHits = new Map();
const noteHits = new Map();
let globalDay = { day: '', n: 0 };

const now = () => Date.now();
const isOpen = () => now() >= OPEN_AT.getTime();

function ipOf(req) {
  const fwd = req.headers['x-forwarded-for'];
  const raw = (typeof fwd === 'string' && fwd.split(',')[0].trim()) || req.socket?.remoteAddress || 'unknown';
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
}

function bump(map, key, limit, windowMs) {
  const t = now();
  const cur = map.get(key);
  if (!cur || cur.resetAt < t) { map.set(key, { n: 1, resetAt: t + windowMs }); return true; }
  if (cur.n >= limit) return false;
  cur.n += 1;
  return true;
}

const b64 = (buf) => Buffer.from(buf).toString('base64url');
const sign = (exp) => b64(crypto.createHmac('sha256', SECRET).update(`owner:${exp}`).digest());

function makeCookie() {
  const exp = now() + SESSION_TTL_MS;
  const val = `${exp}.${sign(exp)}`;
  const secure = /https/i.test(String(process.env.VERCEL ? 'https' : '')) || process.env.COOKIE_SECURE === '1';
  return `ny_owner=${val}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_MS / 1000}${secure ? '; Secure' : ''}`;
}

function sessionValid(req) {
  const cookie = req.headers.cookie || '';
  const m = cookie.match(/(?:^|;\s*)ny_owner=([^;]+)/);
  if (!m) return false;
  const [expRaw, sig] = m[1].split('.');
  const exp = Number(expRaw);
  if (!exp || !sig || exp < now()) return false;
  const want = sign(exp);
  const a = Buffer.from(sig);
  const b = Buffer.from(want);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function passOk(input) {
  if (!PASS_HASH || typeof input !== 'string') return false;
  const got = crypto.scryptSync(input, PASS_HASH.salt, 32);
  return got.length === PASS_HASH.hash.length && crypto.timingSafeEqual(got, PASS_HASH.hash);
}

const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'geolocation=(), camera=(), microphone=()',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; " +
    "media-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
};

function send(res, code, body, headers = {}) {
  res.writeHead(code, { ...BASE_HEADERS, ...headers });
  res.end(body);
}
function json(res, code, obj, headers = {}) {
  send(res, code, JSON.stringify(obj), {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
}

async function readBody(req, limit = 8 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function cleanStr(v, max) {
  if (typeof v !== 'string') return '';
  return v
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .trim()
    .slice(0, max);
}

export async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  const ip = ipOf(req);

  try {
    if (req.method === 'GET' && p === '/api/status') {
      let ready = store.kind !== 'unconfigured';
      let storageError = null;
      if (ready && typeof store.check === 'function') {
        try {
          await Promise.race([
            store.check(),
            new Promise((_, reject) => setTimeout(() => reject(new Error('check_timeout')), 1500)),
          ]);
        } catch (err) {
          ready = false;
          const msg = String(err?.message || '');
          const m = msg.match(/^store_[a-z0-9_]+$/);
          storageError = m ? m[0] : msg === 'check_timeout' ? 'timeout' : 'check_failed';
        }
      }
      return json(res, 200, {
        open_at: OPEN_AT.toISOString(),
        open: isOpen(),
        server_time: new Date().toISOString(),
        storage: store.kind,
        ready,
        ...(storageError ? { storage_error: storageError } : {}),
      });
    }

    if (req.method === 'POST' && p === '/api/notes') {
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { return json(res, 400, { error: 'bad_request' }); }

      if (body && typeof body.trap === 'string' && body.trap.trim() !== '') {
        return json(res, 201, { ok: true, id: crypto.randomUUID(), received_at: new Date().toISOString() });
      }

      // مفيش تخزين دائم متوصل: بنرفض من الأول بدل ما نوعد بحاجة مش هتتحفظ.
      if (store.kind === 'unconfigured') return json(res, 503, { error: 'storage_unconfigured' });

      const text = cleanStr(body?.text, MAX_TEXT);
      const name = cleanStr(body?.name, MAX_NAME);
      const topic = Object.hasOwn(TOPICS, body?.topic) ? body.topic : 'other';
      const topicCustom = topic === 'other' ? cleanStr(body?.topic_custom, MAX_TOPIC_CUSTOM) : '';

      if (text.length < MIN_TEXT) return json(res, 400, { error: 'too_short', min: MIN_TEXT });
      if (!bump(noteHits, ip, 8, 10 * 60 * 1000)) return json(res, 429, { error: 'too_many' });

      const day = new Date().toISOString().slice(0, 10);
      if (globalDay.day !== day) globalDay = { day, n: 0 };
      if (globalDay.n >= 400) return json(res, 429, { error: 'too_many' });

      const note = {
        id: crypto.randomUUID(),
        topic,
        topic_custom: topicCustom,
        name,
        text,
        received_at: new Date().toISOString(),
      };

      try {
        await store.append(note);
      } catch (err) {
        console.error('تخزين فشل:', err?.message);
        return json(res, 503, { error: 'storage_unavailable' });
      }
      globalDay.n += 1;
      return json(res, 201, { ok: true, id: note.id, received_at: note.received_at });
    }

    if (req.method === 'POST' && p === '/api/owner/login') {
      if (!PASS_HASH) return json(res, 503, { error: 'owner_not_configured' });
      if (!isOpen()) return json(res, 423, { error: 'locked', open_at: OPEN_AT.toISOString() });
      if (!bump(loginHits, ip, 5, 15 * 60 * 1000)) return json(res, 429, { error: 'too_many' });
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { return json(res, 400, { error: 'bad_request' }); }
      if (!passOk(body?.pass)) return json(res, 401, { error: 'wrong_pass' });
      return json(res, 200, { ok: true, open: isOpen(), open_at: OPEN_AT.toISOString() }, {
        'Set-Cookie': makeCookie(),
      });
    }

    if (req.method === 'POST' && p === '/api/owner/logout') {
      return json(res, 200, { ok: true }, {
        'Set-Cookie': 'ny_owner=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0',
      });
    }

    if (req.method === 'GET' && p === '/api/owner/notes') {
      if (!PASS_HASH) return json(res, 503, { error: 'owner_not_configured' });
      if (!sessionValid(req)) return json(res, 401, { error: 'unauthorized' });
      if (!isOpen()) return json(res, 423, { error: 'locked', open_at: OPEN_AT.toISOString() });
      if (store.kind === 'unconfigured') return json(res, 503, { error: 'storage_unconfigured' });
      const notes = await store.list();
      return json(res, 200, { count: notes.length, open_at: OPEN_AT.toISOString(), notes });
    }

    if (req.method === 'GET' && p === '/api/owner/export') {
      if (!PASS_HASH) return json(res, 503, { error: 'owner_not_configured' });
      if (!sessionValid(req)) return json(res, 401, { error: 'unauthorized' });
      if (!isOpen()) return json(res, 423, { error: 'locked', open_at: OPEN_AT.toISOString() });
      if (store.kind === 'unconfigured') return json(res, 503, { error: 'storage_unconfigured' });
      const notes = await store.list();
      const body = notes
        .map((n, i) => {
          const d = new Date(n.received_at)
            .toLocaleString('ar-EG-u-nu-latn', {
              timeZone: 'Africa/Cairo',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })
            .replace(' في ', '، ');
          return `${i + 1}) ${topicLabel(n)} — ${n.name || 'بدون اسم'} — ${d}\n${n.text}\n`;
        })
        .join('\n');
      return send(res, 200, body, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': 'attachment; filename="newyear-notes.txt"',
        'Cache-Control': 'no-store',
      });
    }

    if (p.startsWith('/api/')) return json(res, 404, { error: 'not_found' });
    return json(res, 404, { error: 'not_found' });
  } catch (err) {
    if (err?.message === 'too_large') return json(res, 413, { error: 'too_large' });
    console.error('خطأ:', err?.message);
    return json(res, 500, { error: 'server_error' });
  }
}

export const config = { openAt: OPEN_AT, hasOwnerPass: Boolean(PASS_HASH), storeKind: store.kind };
