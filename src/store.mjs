// تخزين الرسايل — بيتشتغل محليًا على ملف، وعلى Vercel على Upstash Redis (REST).
// لو مفيش أي تخزين متوصل، السيرفر بيرفض يستقبل رسايل بدل ما يضيّعها.
import fsp from 'node:fs/promises';
import path from 'node:path';

const NOTES_KEY = process.env.NOTES_KEY || 'newyear:notes';

function upstashConfigured() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

async function upstash(cmd) {
  const res = await fetch(process.env.UPSTASH_REDIS_REST_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`,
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

export function createStore({ dataDir }) {
  if (upstashConfigured()) {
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
  };
}
