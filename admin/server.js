'use strict';
/*
 * Portfolio admin server.
 *   npm start            -> http://localhost:8080        (the site)
 *                           http://localhost:8080/admin  (the admin panel)
 *
 * Environment variables (all optional):
 *   PORT=8080             port to listen on
 *   HOST=127.0.0.1        use 0.0.0.0 to reach it from other devices / a server
 *   ADMIN_PASSWORD=...    use this password instead of the one saved in .admin/
 *   ADMIN_SECRET=...      fixed session secret (keeps you logged in across restarts with ADMIN_PASSWORD)
 *   TRUST_PROXY=1         set when running behind nginx / a host with HTTPS
 *   MESSAGES_ORIGINS=...  extra sites allowed to send the message form, comma separated
 *                         (the "Website address" from Site & SEO is always allowed)
 *   AUTO_PUBLISH=0        don't push every saved change to GitHub (then use the Publish page)
 */
const path = require('path');
const express = require('express');

const ROOT = path.resolve(__dirname, '..');
const auth = require('./lib/auth').create(path.join(ROOT, '.admin'));
const store = require('./lib/store').create(ROOT);
const git = require('./lib/git').create(ROOT);
const inbox = require('./lib/messages').create(path.join(ROOT, '.admin'));
const projects = require('./lib/projects').create(store);

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '127.0.0.1';

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'same-origin');
  next();
});

/* ---------------- public site ---------------- */

app.get(['/', '/index.html'], (req, res) => res.sendFile(path.join(ROOT, 'index.html')));
for (const dir of ['css', 'js', 'images', 'videos']) app.use(`/${dir}`, express.static(path.join(ROOT, dir)));

/* ---------------- admin panel ---------------- */

app.use('/admin', (req, res, next) => { res.set('X-Frame-Options', 'SAMEORIGIN'); next(); },
  express.static(path.join(__dirname, 'ui'), { index: 'index.html' }));

/* ---------------- public: collaboration message form ---------------- */

function messageCors(req, res, next) {
  const origin = req.get('Origin');
  if (!origin) return next(); // same-origin form posts from old browsers, curl, etc.
  const allowed = new Set([`${req.protocol}://${req.get('host')}`]);
  try { allowed.add(new URL(store.load().site.url).origin); } catch { /* no site url */ }
  for (const o of String(process.env.MESSAGES_ORIGINS || '').split(',')) if (o.trim()) allowed.add(o.trim().replace(/\/$/, ''));
  if (!allowed.has(origin)) return res.status(403).json({ error: 'This site may not send messages here.' });
  res.set({ 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' });
  next();
}

// max 5 messages per visitor every 15 minutes
const sent = new Map();
function messageLimit(req, res, next) {
  const now = Date.now();
  const hits = (sent.get(req.ip) || []).filter(t => now - t < 15 * 60e3);
  if (hits.length >= 5) return res.status(429).json({ error: 'Too many messages. Please try again later.' });
  hits.push(now); sent.set(req.ip, hits);
  if (sent.size > 5000) sent.clear();
  next();
}

app.options('/api/public/messages', messageCors, (req, res) => res.sendStatus(204));
app.post('/api/public/messages', messageCors, express.json({ limit: '20kb' }), messageLimit, (req, res) => {
  res.set('Cache-Control', 'no-store');
  const body = req.body || {};
  if (body.website) return res.json({ ok: true }); // hidden field filled in: a spam bot
  try { inbox.add(body); res.json({ ok: true }); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

/* ---------------- API ---------------- */

// Video upload: its own route, because videos are bigger than the 15 MB limit of the other calls.
app.post('/api/videos', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.get('X-Admin') !== '1') return res.status(403).json({ error: 'Forbidden' });
  if (!auth.isLoggedIn(req)) return res.status(401).json({ error: 'Please log in.' });
  next();
}, express.json({ limit: '60mb' }), (req, res) => {
  try {
    const { name, data } = req.body || {};
    const saved = store.saveVideo(name, data);
    git.schedule('videos');
    res.json(saved);
  } catch (e) { res.status(400).json({ error: e.message || String(e) }); }
});

const api = express.Router();
api.use(express.json({ limit: '15mb' }));
api.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  // Blocks cross-site requests: browsers can't add this header from another site without CORS.
  if (req.method !== 'GET' && req.get('X-Admin') !== '1') return res.status(403).json({ error: 'Forbidden' });
  next();
});

const isLocal = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
const secure = req => req.secure;
const wrap = fn => async (req, res) => {
  try { await fn(req, res); }
  catch (e) { res.status(400).json({ error: e.message || String(e) }); }
};

api.get('/session', (req, res) => res.json({
  setUp: auth.isSetUp(),
  loggedIn: auth.isLoggedIn(req),
  canSetUp: !auth.isSetUp() && isLocal(req),
  envPassword: auth.usesEnv(),
}));

api.post('/setup', wrap((req, res) => {
  if (auth.isSetUp()) throw new Error('A password already exists.');
  if (!isLocal(req)) throw new Error('First-time setup only works on this computer (localhost), or set ADMIN_PASSWORD.');
  const { password } = req.body || {};
  if (typeof password !== 'string' || password.length < 8) throw new Error('Use at least 8 characters.');
  auth.setPassword(password);
  auth.issue(res, secure(req));
  res.json({ ok: true });
}));

api.post('/login', wrap((req, res) => {
  const ip = req.ip;
  if (auth.limited(ip)) return res.status(429).json({ error: 'Too many tries. Wait 15 minutes.' });
  if (!auth.checkPassword((req.body || {}).password)) {
    auth.failed(ip);
    return res.status(401).json({ error: 'Wrong password.' });
  }
  auth.succeeded(ip);
  auth.issue(res, secure(req));
  res.json({ ok: true });
}));

api.post('/logout', (req, res) => { auth.clear(res); res.json({ ok: true }); });

// everything below needs a login
api.use((req, res, next) => (auth.isLoggedIn(req) ? next() : res.status(401).json({ error: 'Please log in.' })));

// every successful change to the site is published to GitHub by itself, so the live site stays in sync
const SITE_CHANGES = new Map([['content', 'content'], ['images', 'images'], ['projects', 'projects'], ['backups', 'restored backup'], ['rebuild', 'rebuild']]);
api.use((req, res, next) => {
  const reason = req.method !== 'GET' && SITE_CHANGES.get(req.path.split('/')[1]);
  if (reason) res.on('finish', () => { if (res.statusCode < 400) git.schedule(reason); });
  next();
});

api.post('/password', wrap((req, res) => {
  const { current, next: pw } = req.body || {};
  if (!auth.checkPassword(current)) throw new Error('Current password is wrong.');
  if (typeof pw !== 'string' || pw.length < 8) throw new Error('Use at least 8 characters.');
  auth.setPassword(pw);
  auth.issue(res, secure(req));
  res.json({ ok: true });
}));

api.get('/content', wrap((req, res) => res.json(store.load())));
api.put('/content', wrap((req, res) => { store.save(req.body); res.json({ ok: true, savedAt: new Date().toISOString() }); }));
api.post('/preview', wrap((req, res) => res.type('html').send(store.preview(req.body))));
api.post('/rebuild', wrap((req, res) => { store.buildSite(); res.json({ ok: true }); }));

api.get('/images', wrap((req, res) => res.json(store.listImages())));
api.post('/images', wrap((req, res) => {
  const { name, data, overwrite } = req.body || {};
  res.json(store.saveImage(name, data, { overwrite: !!overwrite }));
}));
api.get('/images/:name/usage', wrap((req, res) => res.json(store.imageUsage(req.params.name))));
api.delete('/images/:name', wrap((req, res) => { store.deleteImage(req.params.name); res.json({ ok: true }); }));

// project cards: each call saves right away (with a backup) and rebuilds the site
api.get('/projects', wrap((req, res) => res.json(projects.list())));
api.post('/projects', wrap((req, res) => {
  const { project, position } = req.body || {};
  res.status(201).json(projects.add(project, position));
}));
api.post('/projects/reorder', wrap((req, res) => res.json(projects.reorder((req.body || {}).ids))));
api.put('/projects/:id', wrap((req, res) => res.json(projects.update(req.params.id, req.body || {}))));
api.delete('/projects/:id', wrap((req, res) => res.json(projects.remove(req.params.id))));

api.get('/messages', wrap((req, res) => res.json(inbox.all())));
api.get('/messages/unread', wrap((req, res) => res.json({ unread: inbox.unread() })));
api.patch('/messages/:id', wrap((req, res) => res.json(inbox.update(req.params.id, req.body || {}))));
api.delete('/messages/:id', wrap((req, res) => { inbox.remove(req.params.id); res.json({ ok: true }); }));

api.get('/backups', wrap((req, res) => res.json(store.listBackups())));
api.post('/backups/:id/restore', wrap((req, res) => { store.restoreBackup(req.params.id); res.json({ ok: true }); }));

api.get('/publish', wrap(async (req, res) => res.json(await git.status())));
api.get('/sync', wrap(async (req, res) => res.json(await git.syncStatus())));
api.post('/publish', wrap(async (req, res) => res.json(await git.publish((req.body || {}).message))));

api.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use('/api', api);

app.use((req, res) => res.status(404).type('text').send('Not found'));

app.listen(PORT, HOST, () => {
  const shown = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log(`\n  Portfolio site:  http://${shown}:${PORT}/`);
  console.log(`  Admin panel:     http://${shown}:${PORT}/admin\n`);
  if (!auth.isSetUp()) console.log('  First visit to /admin asks you to create a password.\n');
});
