'use strict';
/*
 * Password login for the admin panel, built on Node's crypto (no extra deps).
 * - Password hash (scrypt) + session secret live in .admin/credentials.json,
 *   which is git-ignored and never published.
 * - Or set the ADMIN_PASSWORD environment variable (handy on a server).
 * - Sessions are HMAC-signed, HttpOnly, SameSite=Strict cookies.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const COOKIE = 'pf_admin';
const SESSION_HOURS = 12;

function create(privateDir) {
  const file = path.join(privateDir, 'credentials.json');
  let creds = null;

  function load() {
    if (process.env.ADMIN_PASSWORD) {
      if (!creds || creds.fromEnv !== process.env.ADMIN_PASSWORD) {
        const salt = crypto.randomBytes(16).toString('hex');
        creds = {
          fromEnv: process.env.ADMIN_PASSWORD,
          salt,
          hash: crypto.scryptSync(process.env.ADMIN_PASSWORD, salt, 64).toString('hex'),
          secret: process.env.ADMIN_SECRET || crypto.randomBytes(32).toString('hex'),
        };
      }
      return creds;
    }
    if (!creds && fs.existsSync(file)) creds = JSON.parse(fs.readFileSync(file, 'utf8'));
    return creds;
  }

  const isSetUp = () => !!load();
  const usesEnv = () => !!process.env.ADMIN_PASSWORD;

  function setPassword(password) {
    if (usesEnv()) throw new Error('The password comes from ADMIN_PASSWORD. Change it there.');
    const salt = crypto.randomBytes(16).toString('hex');
    creds = {
      salt,
      hash: crypto.scryptSync(password, salt, 64).toString('hex'),
      // a new secret logs out every other open session
      secret: crypto.randomBytes(32).toString('hex'),
    };
    fs.mkdirSync(privateDir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(creds, null, 2), { mode: 0o600 });
  }

  function checkPassword(password) {
    const c = load();
    if (!c || typeof password !== 'string') return false;
    const got = crypto.scryptSync(password, c.salt, 64);
    const want = Buffer.from(c.hash, 'hex');
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  }

  const sign = value => crypto.createHmac('sha256', load().secret).update(value).digest('base64url');

  function issue(res, secure) {
    const expires = Date.now() + SESSION_HOURS * 3600e3;
    const value = `${expires}.${crypto.randomBytes(9).toString('base64url')}`;
    res.cookie(COOKIE, `${value}.${sign(value)}`, {
      httpOnly: true, sameSite: 'strict', secure, path: '/', maxAge: SESSION_HOURS * 3600e3,
    });
  }

  function clear(res) { res.clearCookie(COOKIE, { path: '/' }); }

  function readCookie(req) {
    const raw = req.headers.cookie || '';
    const m = raw.split(/;\s*/).find(p => p.startsWith(COOKIE + '='));
    return m ? decodeURIComponent(m.slice(COOKIE.length + 1)) : '';
  }

  function isLoggedIn(req) {
    if (!load()) return false;
    const token = readCookie(req);
    const i = token.lastIndexOf('.');
    if (i < 0) return false;
    const value = token.slice(0, i), sig = token.slice(i + 1);
    const want = sign(value);
    if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return false;
    return Number(value.split('.')[0]) > Date.now();
  }

  /* simple brute-force protection: 8 wrong tries per IP -> 15 min lock */
  const tries = new Map();
  function limited(ip) {
    const t = tries.get(ip);
    return t && t.count >= 8 && Date.now() - t.first < 15 * 60e3;
  }
  function failed(ip) {
    const t = tries.get(ip);
    if (!t || Date.now() - t.first > 15 * 60e3) tries.set(ip, { count: 1, first: Date.now() });
    else t.count++;
  }
  const succeeded = ip => tries.delete(ip);

  return { isSetUp, usesEnv, setPassword, checkPassword, issue, clear, isLoggedIn, limited, failed, succeeded };
}

module.exports = { create };
