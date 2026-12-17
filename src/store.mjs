// تخزين الرسايل.
// - على الاستضافة: Supabase (REST + secret key من السيرفر بس)، أو Upstash Redis لو متوصل.
// - محليًا: ملف data/notes.jsonl.
// - على استضافة من غير أي تخزين دائم: مقفول خالص (fail-closed) بدل ما نكتب على قرص مؤقت
//   ونوعد حد إن رسالته وصلت وهي بتضيع.
import fsp from 'node:fs/promises';
import path from 'node:path';

const NOTES_KEY = process.env.NOTES_KEY || 'newyear:notes';
const ON_VERCEL = Boolean(process.env.VERCEL);
const ALLOW_FILE = process.env.ALLOW_FILE_STORE === '1' || !ON_VERCEL;

// ---------- Supabase (الطريق الأساسي) ----------
function cleanEnv(v) {
  // نسخة اللصق على الموبايل بتحط أحيانًا مسافات أو سطور أو علامات تنصيص حوالين القيمة.
  return String(v || '')
    .trim()
    .replace(/^["'\u2018\u2019\u201c\u201d]+|["'\u2018\u2019\u201c\u201d]+$/g, '')
    .trim();
}

const SB_URL = cleanEnv(process.env.SUPABASE_URL).replace(/\/+$/, '');
const SB_KEY = cleanEnv(
  process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY
);
const SB_TABLE = cleanEnv(process.env.SUPABASE_TABLE) || 'newyear_notes';

function supabaseConfigured() {
  return Boolean(SB_URL && SB_KEY);
}

function sbHeaders() {
  const h = { apikey: SB_KEY, 'Content-Type': 'application/json' };
  // المفاتيح القديمة (service_role) JWT وبتتبعت كمان في Authorization.
  // المفاتيح الجديدة (sb_secret_...) بتتبعت على apikey بس — مش JWT.
  if (SB_KEY.startsWith('eyJ')) h.Authorization = `Bearer ${SB_KEY}`;
  return h;
}

async function sb(query, init = {}) {
  // أخطاء الإعداد بنسميها بكود واضح عشان تبان في /api/status من غير ما نكشف أي سر.
  try {
    new URL(SB_URL);
  } catch {
    throw new Error('store_bad_url');
  }
  if (!/^[\x21-\x7e]+$/.test(SB_KEY)) throw new Error('store_bad_key');
  let res;
  try {
    res = await fetch(`${SB_URL}/rest/v1/${SB_TABLE}${query}`, {
      ...init,
      headers: { ...sbHeaders(), ...(init.headers || {}) },
      cache: 'no-store',
    });
  } catch {
    throw new Error('store_network');
  }
  if (!res.ok) throw new Error(`store_http_${res.status}`);
  return res;
}

function supabaseStore() {
  return {
    kind: 'supabase',
    async append(note) {
      await sb('', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          id: note.id,
          topic: note.topic,
          topic_custom: note.topic_custom || null,
          name: note.name || null,
          text: note.text,
          received_at: note.received_at,
        }),
      });
    },
    async list() {
      const res = await sb('?select=id,topic,topic_custom,name,text,received_at&order=received_at.asc');
      const rows = await res.json();
      return (Array.isArray(rows) ? rows : []).map((r) => ({
        id: r.id,
        topic: r.topic,
        topic_custom: r.topic_custom || '',
        name: r.name || '',
        text: r.text,
        received_at: r.received_at,
      }));
    },
    async count() {
      return (await this.list()).length;
    },
    async check() {
      await sb('?select=id&limit=1');
      return true;
    },
  };
}

// ---------- Upstash Redis (بديل) ----------
// Vercel Marketplace (Upstash for Redis) بيدي KV_REST_API_URL/TOKEN،
// وUpstash مباشرة بيدي UPSTASH_REDIS_REST_URL/TOKEN — بنقبل الاتنين.
function redisCreds() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  return url && token ? { url, token } : null;
}

async function upstash(cmd) {
  const creds = redisCreds();
  if (!creds) throw new Error('storage_unconfigured');
  const res = await fetch(creds.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${creds.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(cmd),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`store_http_${res.status}`);
  const body = await res.json();
  if (body.error) throw new Error('store_error');
  return body.result;
}

function redisStore() {
  return {
    kind: 'upstash',
    async append(note) {
      await upstash(['LPUSH', NOTES_KEY, JSON.stringify(note)]);
    },
    async list() {
      const raw = (await upstash(['LRANGE', NOTES_KEY, '0', '-1'])) || [];
      const out = [];
      for (const line of raw) {
        try { out.push(JSON.parse(line)); } catch { /* سطر تالف يتخطى */ }
      }
      return out.reverse(); // الأقدم الأول
    },
    async count() {
      return Number((await upstash(['LLEN', NOTES_KEY])) || 0);
    },
    async check() {
      await upstash(['LLEN', NOTES_KEY]);
      return true;
    },
  };
}

export function createStore({ dataDir }) {
  if (supabaseConfigured()) return supabaseStore();
  if (redisCreds()) return redisStore();

  if (!ALLOW_FILE) {
    // على الاستضافة من غير تخزين دائم: مش بنستقبل رسايل ومش بنقول إنها وصلت.
    return {
      kind: 'unconfigured',
      async append() {
        throw new Error('storage_unconfigured');
      },
      async list() {
        return [];
      },
      async count() {
        return 0;
      },
      async check() {
        return false;
      },
    };
  }

  const file = path.join(dataDir, 'notes.jsonl');
  return {
    kind: 'file',
    async append(note) {
      await fsp.mkdir(dataDir, { recursive: true });
      const fh = await fsp.open(file, 'a', 0o600);
      try {
        await fh.writeFile(JSON.stringify(note) + '\n', 'utf8');
        await fh.sync(); // لازم يتأكد إنها على القرص قبل ما نقول "وصلت"
      } finally {
        await fh.close();
      }
    },
    async list() {
      let raw = '';
      try {
        raw = await fsp.readFile(file, 'utf8');
      } catch (e) {
        if (e.code === 'ENOENT') return [];
        throw e;
      }
      const out = [];
      for (const line of raw.split('\n')) {
        if (!line.trim()) continue;
        try { out.push(JSON.parse(line)); } catch { /* سطر تالف يتخطى */ }
      }
      return out;
    },
    async count() {
      return (await this.list()).length;
    },
    async check() {
      return true;
    },
  };
}
