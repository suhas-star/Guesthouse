// Self-hosted runner: serves the same app as the Cloudflare Worker, on Node.js 22+ with a SQLite file.
// Put it behind an HTTPS reverse proxy (nginx, IIS ARR, a load balancer...) that sets X-Forwarded-Proto.
//
//   npm run build && npm start
//
// Environment:
//   PORT              default 8080
//   HOST              default 0.0.0.0
//   DB_PATH           default ./var/ltmgh.sqlite
//   RESEND_API_KEY    enables "Forgot password" e-mails (resend.com)
//   MAIL_FROM         default "Zuna Hotel Desk <noreply@zuna.ai>"
//   PRIMARY_HOST      e.g. gh.zuna.ai: other *.zuna.ai hosts 301-redirect there
//   VAPID_PRIVATE_KEY enables push notifications (base64url private key of the app's VAPID key pair)
//   TRUST_PROXY       "1" (default) uses X-Forwarded-Proto / X-Forwarded-Host
//   INSECURE_COOKIES  "1" only for local testing over plain http on a non-localhost name
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {openDb} from './db.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const worker = (await import(pathToFileURL(path.join(root, 'worker.mjs')).href)).default;
const E = process.env;
// a folder that behaves like the Workers KV namespace used for backups (value file + .meta.json beside it)
function dirKV(dir) { fs.mkdirSync(dir, {recursive: true}); const f = (k) => path.join(dir, k.replace(/[^\w.-]/g, '_'));
  return {put: async (k, v, o) => { fs.writeFileSync(f(k), Buffer.from(v)); fs.writeFileSync(f(k) + '.meta.json', JSON.stringify({name: k, metadata: (o && o.metadata) || null})); },
    get: async (k) => { try { const b = fs.readFileSync(f(k)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); } catch (e) { return null; } },
    delete: async (k) => { for (const x of [f(k), f(k) + '.meta.json']) try { fs.unlinkSync(x); } catch (e) {} },
    list: async (o) => ({keys: fs.readdirSync(dir).filter((n) => n.endsWith('.meta.json')).map((n) => JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'))).filter((m) => m.name.startsWith((o && o.prefix) || ''))})}; }
const env = {
  DB: openDb(E.DB_PATH || path.join(root, 'var', 'ltmgh.sqlite')),
  RESEND_API_KEY: E.RESEND_API_KEY || '',
  MAIL_FROM: E.MAIL_FROM || undefined,
  PRIMARY_HOST: E.PRIMARY_HOST || '',
  VOUCHER_TOKEN: E.VOUCHER_TOKEN || '',
  VAPID_PRIVATE_KEY: E.VAPID_PRIVATE_KEY || '',
  BACKUPS: dirKV(E.BACKUP_DIR || path.join(root, 'var', 'backups')),
};
const trust = E.TRUST_PROXY !== '0', MAX_BODY = 12 * 1024 * 1024;  // vouchers carry base64 PDFs

const server = http.createServer(async (req, res) => {
  try {
    const chunks = []; let size = 0;
    for await (const c of req) { size += c.length; if (size > MAX_BODY) { res.writeHead(413).end(); return; } chunks.push(c); }
    const proto = (trust && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim()) || (req.socket.encrypted ? 'https' : 'http');
    const host = (trust && req.headers['x-forwarded-host']) || req.headers.host || 'localhost';
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (v != null) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
    const r = await worker.fetch(new Request(proto + '://' + host + req.url, {method: req.method, headers, body: chunks.length && !['GET', 'HEAD'].includes(req.method) ? Buffer.concat(chunks) : undefined}), env);
    const out = {};
    r.headers.forEach((v, k) => { if (k !== 'set-cookie') out[k] = v; });
    const cookies = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
    if (cookies.length) out['set-cookie'] = E.INSECURE_COOKIES === '1' ? cookies.map((c) => c.replace(/;\s*Secure/i, '')) : cookies;
    res.writeHead(r.status, out);
    res.end(req.method === 'HEAD' ? undefined : Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    console.error(new Date().toISOString(), req.method, req.url, e);
    if (!res.headersSent) res.writeHead(500, {'content-type': 'text/plain'});
    res.end('Server error');
  }
});
// the same two crons as the live Worker (wrangler.toml): live hotel sync every 15 minutes, and the nightly job at 02:30 UTC
// (document-expiry reminders, backup, audit clean-up). Nothing runs at start-up.
const cron = (expr) => worker.scheduled && worker.scheduled({cron: expr, scheduledTime: Date.now()}, env, {waitUntil: (p) => p.catch((e) => console.error('cron ' + expr, e))});
const every15 = () => { const now = Date.now(), next = Math.ceil((now + 1) / 900e3) * 900e3; setTimeout(() => { cron('*/15 * * * *'); every15(); }, next - now).unref(); };
const nightly = () => { const d = new Date(), t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 2, 30), next = t > Date.now() ? t : t + 864e5;
  setTimeout(() => { cron('30 2 * * *'); nightly(); }, next - Date.now()).unref(); };
every15(); nightly();
server.listen(+(E.PORT || 8080), E.HOST || '0.0.0.0', () => console.log('Guest house portal listening on', (E.HOST || '0.0.0.0') + ':' + (E.PORT || 8080)));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => server.close(() => process.exit(0)));
