'use strict';
/*
 * Collaboration messages sent from the site's form.
 * Stored in .admin/messages.json (git-ignored: messages are private and are
 * never published with the site).
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const MAX_MESSAGES = 2000;
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

function create(privateDir) {
  const file = path.join(privateDir, 'messages.json');

  const load = () => {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return []; }
  };
  const save = list => {
    fs.mkdirSync(privateDir, { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(list, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, file);
  };

  const clean = (v, max) => String(v === undefined || v === null ? '' : v)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);

  /** Validate and store a message from the public form. */
  function add(body) {
    const b = body && typeof body === 'object' ? body : {};
    const msg = {
      name: clean(b.name, 100),
      email: clean(b.email, 200),
      type: clean(b.type, 100),
      message: clean(b.message, 5000),
    };
    if (!msg.name) throw new Error('Please write your name.');
    if (!EMAIL_RE.test(msg.email)) throw new Error('Please write a valid email.');
    if (msg.message.length < 5) throw new Error('Please write a message.');

    let list = load();
    if (list.length >= MAX_MESSAGES) {
      // make room by dropping the oldest archived message, otherwise refuse
      const i = list.map(m => m.archived).lastIndexOf(true);
      if (i < 0) throw new Error('The inbox is full. Please contact me another way.');
      list.splice(i, 1);
    }
    const full = { id: crypto.randomUUID(), date: new Date().toISOString(), ...msg, read: false, starred: false, archived: false };
    list = [full, ...list];
    save(list);
    return full;
  }

  const all = () => load();
  const unread = () => load().filter(m => !m.read && !m.archived).length;

  function update(id, patch) {
    const list = load();
    const m = list.find(x => x.id === id);
    if (!m) throw new Error('Message not found.');
    for (const k of ['read', 'starred', 'archived']) if (typeof patch[k] === 'boolean') m[k] = patch[k];
    save(list);
    return m;
  }

  function remove(id) {
    const list = load();
    const next = list.filter(x => x.id !== id);
    if (next.length === list.length) throw new Error('Message not found.');
    save(next);
  }

  return { add, all, unread, update, remove };
}

module.exports = { create };
