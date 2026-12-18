/* Portfolio admin panel: vanilla JS, no build step. */
(() => {
  'use strict';

  /* ================= helpers ================= */

  const $ = (s, el = document) => el.querySelector(s);
  const PROPS = new Set(['value', 'checked', 'disabled', 'hidden', 'selected']);

  /** h('div.card', {attrs, on: {click}}, ...children) */
  function h(sel, props, ...kids) {
    const [tag, ...cls] = sel.split('.');
    const el = document.createElement(tag || 'div');
    if (cls.length) el.className = cls.join(' ');
    let value;
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
      else if (k === 'class') el.className = [el.className, v].filter(Boolean).join(' ');
      else if (k === 'text') el.textContent = v;
      else if (k === 'value') value = v;
      else if (PROPS.has(k)) el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid === null || kid === undefined || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    if (value !== undefined) el.value = value;
    return el;
  }

  /** replaceChildren that skips null/false entries */
  const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));

  let uid = 0;
  const nextId = () => `f${++uid}`;
  const clone = o => JSON.parse(JSON.stringify(o));
  const fmtSize = b => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
  const fmtDate = iso => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const imgSrc = p => (!p ? '' : /^(https?:)?\/\//.test(p) || p.startsWith('/') ? p : `/${p}`);

  async function api(method, url, body) {
    const res = await fetch(`/api${url}`, {
      method,
      credentials: 'same-origin',
      headers: { 'X-Admin': '1', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const isJson = (res.headers.get('content-type') || '').includes('json');
    const data = isJson ? await res.json() : await res.text();
    if (res.status === 401 && !['/login', '/setup'].includes(url)) { showGate('login'); }
    if (!res.ok) throw new Error((data && data.error) || res.statusText);
    // the server publishes every saved change to the live site: show it
    if (method !== 'GET' && /^\/(content|images|projects|backups|rebuild)\b/.test(url)) kickSync();
    return data;
  }

  /** toast('Saved'), toast('Oops', 'err'), toast('Deleted', 'ok', { label: 'Undo', fn }) */
  function toast(msg, kind = 'ok', action) {
    const t = h('div.toast', { class: `toast--${kind}`, role: kind === 'err' ? 'alert' : 'status' }, h('span', {}, msg));
    if (action) {
      t.append(h('button.toast__action', {
        type: 'button',
        on: { click: () => { t.remove(); action.fn(); } },
      }, action.label));
    }
    $('#toasts').append(t);
    const ms = action ? 8000 : kind === 'err' ? 6000 : 3000;
    setTimeout(() => t.classList.add('out'), ms);
    setTimeout(() => t.remove(), ms + 500);
  }

  function autosize(ta) {
    const fit = () => { ta.style.height = 'auto'; ta.style.height = `${ta.scrollHeight + 2}px`; };
    ta.addEventListener('input', fit);
    requestAnimationFrame(fit);
    return ta;
  }

  /** Walk a dot path, creating objects on the way. Returns [parent, lastKey]. */
  function resolve(root, path) {
    const parts = path.split('.');
    let o = root;
    for (const p of parts.slice(0, -1)) {
      if (!o[p] || typeof o[p] !== 'object') o[p] = {};
      o = o[p];
    }
    return [o, parts[parts.length - 1]];
  }

  /* ================= state ================= */

  let content = null;
  let savedJSON = '';
  let pageId = 'hero';
  let previewOn = false;
  let session = {};
  const openItems = new WeakSet();

  const isDirty = () => content && JSON.stringify(content) !== savedJSON;

  function onEdit() {
    const dirty = isDirty();
    $('#saveBtn').disabled = !dirty;
    $('#discardBtn').disabled = !dirty;
    const st = $('#status');
    st.textContent = dirty ? 'Unsaved changes' : 'All changes saved';
    st.classList.toggle('is-dirty', dirty);
    schedulePreview();
  }

  /* ================= gate (login / setup) ================= */

  let gateMode = 'login';
  function showGate(mode) {
    gateMode = mode;
    $('#app').hidden = true;
    $('#gate').hidden = false;
    const setup = mode === 'setup', locked = mode === 'locked';
    $('#gateTitle').textContent = setup ? 'Create your password' : locked ? 'Admin not set up' : 'Welcome back';
    $('#gateText').textContent = setup
      ? 'First time here. Choose a password (8+ characters) to protect your admin panel.'
      : locked
        ? 'Open this page on the computer running the server (localhost) to create a password, or start the server with ADMIN_PASSWORD set.'
        : 'Enter your password to manage your portfolio.';
    $('#gateConfirmWrap').hidden = !setup;
    $('#gateConfirm').required = setup;
    $('#gatePassword').autocomplete = setup ? 'new-password' : 'current-password';
    $('#gatePassword').closest('label').hidden = locked;
    $('#gateBtn').hidden = locked;
    $('#gateBtn').textContent = setup ? 'Create password & enter' : 'Log in';
    $('#gateError').textContent = '';
    if (!locked) setTimeout(() => $('#gatePassword').focus(), 50);
  }

  $('#gateForm').addEventListener('submit', async e => {
    e.preventDefault();
    const password = $('#gatePassword').value;
    $('#gateError').textContent = '';
    try {
      if (gateMode === 'setup') {
        if (password !== $('#gateConfirm').value) throw new Error('The two passwords are different.');
        await api('POST', '/setup', { password });
      } else {
        await api('POST', '/login', { password });
      }
      $('#gatePassword').value = $('#gateConfirm').value = '';
      await startApp();
    } catch (err) {
      $('#gateError').textContent = err.message;
    }
  });

  /* ================= app shell ================= */

  async function boot() {
    session = await api('GET', '/session');
    if (session.loggedIn) return startApp();
    showGate(session.setUp ? 'login' : session.canSetUp ? 'setup' : 'locked');
  }

  async function startApp() {
    content = await api('GET', '/content');
    savedJSON = JSON.stringify(content);
    session = await api('GET', '/session');
    $('#gate').hidden = true;
    $('#app').hidden = false;
    buildSideNav();
    route();
    onEdit();
    refreshUnread();
    clearInterval(unreadTimer);
    unreadTimer = setInterval(refreshUnread, 60e3);
    refreshSync();
  }

  /* live site status in the top bar: every save is published to GitHub by the server */
  let syncInfo = { auto: true, state: 'idle' };
  let syncTimer = 0;
  const syncBusy = s => s.state === 'pending' || s.state === 'publishing';

  function kickSync() {
    syncInfo = { ...syncInfo, state: syncInfo.auto ? 'pending' : syncInfo.state };
    drawSync();
    clearTimeout(syncTimer);
    syncTimer = setTimeout(refreshSync, 1500);
  }

  async function refreshSync() {
    clearTimeout(syncTimer);
    if (!content) return;
    try { syncInfo = await api('GET', '/sync'); } catch { /* offline or logged out */ }
    drawSync();
    syncTimer = setTimeout(refreshSync, syncBusy(syncInfo) ? 2500 : 30e3);
  }

  async function publishNow() {
    syncInfo = { ...syncInfo, state: 'publishing' };
    drawSync();
    try {
      const r = await api('POST', '/publish', { message: 'Update portfolio content' });
      toast(r.pushed ? 'Published. The live site updates in about a minute.' : 'Saved in git (no GitHub remote, not pushed)');
    } catch (err) { toast(`Publish failed: ${err.message}`, 'err'); }
    refreshSync();
  }

  function drawSync() {
    const el = $('#sync');
    const s = syncInfo;
    const behind = (s.changes || 0) + (s.unpushed || 0) > 0;
    const recent = s.at && Date.now() - new Date(s.at).getTime() < 90e3;
    const btn = label => h('button.sync__btn', { type: 'button', on: { click: publishNow } }, label);
    let kind = '', parts;
    if (syncBusy(s)) { kind = 'is-busy'; parts = ['Publishing to the live site…']; }
    else if (s.state === 'error') { kind = 'is-err'; parts = ['Live site not updated · ', btn('Retry')]; }
    else if (!s.remote) { kind = 'is-behind'; parts = ['Not connected to GitHub']; }
    else if (behind) { kind = 'is-behind'; parts = [s.auto ? 'Live site is behind · ' : 'Not on the live site yet · ', btn('Publish now')]; }
    else if (s.state === 'live' && recent) { parts = ['Published · live in about 1 min']; }
    else { parts = ['Live site up to date']; }
    el.className = `status sync ${kind}`.trim();
    el.title = s.state === 'error' ? s.error : '';
    el.replaceChildren(...parts);
    el.hidden = false;
  }

  /* unread messages badge in the sidebar */
  let unreadTimer = 0;
  async function refreshUnread() {
    if (!content) return;
    try {
      const { unread } = await api('GET', '/messages/unread');
      const b = $('#unreadCount');
      b.hidden = !unread;
      b.textContent = unread > 99 ? '99+' : String(unread);
      b.setAttribute('aria-label', `${unread} unread`);
    } catch { /* offline or logged out */ }
  }

  function buildSideNav() {
    const nav = $('#sideNav');
    nav.replaceChildren(...SCHEMA.map(s => {
      const hidden = s.visibleKey && resolveGet(s.visibleKey) === false;
      return h('button', { type: 'button', 'data-page': s.id, class: hidden ? 'is-off' : '' },
        h('i', { 'aria-hidden': 'true' }, s.icon), s.title, hidden ? h('small', {}, 'hidden') : null);
    }));
  }

  function resolveGet(path) {
    return path.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), content);
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-page]');
    if (!b || !b.closest('.side')) return;
    location.hash = `#/${b.dataset.page}`;
    $('#app').classList.remove('side-open');
  });
  window.addEventListener('hashchange', route);
  $('#menuBtn').addEventListener('click', () => $('#app').classList.toggle('side-open'));

  function route() {
    if (!content) return;
    const id = (location.hash.match(/^#\/([\w-]+)/) || [])[1] || 'hero';
    pageId = id;
    document.querySelectorAll('.side [data-page]').forEach(b => b.classList.toggle('is-active', b.dataset.page === id));
    const section = SCHEMA.find(s => s.id === id);
    const page = $('#page');
    page.scrollTop = 0;
    if (section) renderSection(section);
    else if (TOOLS[id]) TOOLS[id]();
    else { location.hash = '#/hero'; return; }
    if (previewOn) refreshPreview(true);
  }

  function setTitle(t) { $('#pageTitle').textContent = t; document.title = `${t} · Portfolio admin`; }

  /* ================= section editor ================= */

  function renderSection(s) {
    setTitle(s.title);
    const page = $('#page');
    const top = h('div.page__intro', {},
      s.desc ? h('p', {}, s.desc) : null,
      s.visibleKey ? visibilitySwitch(s.visibleKey, 'Show this section on the site', () => buildSideNav()) : null);
    fill(page, top, h('div.card', {}, renderFields(s.fields, content)));
  }

  function visibilitySwitch(path, label, after) {
    const [obj, key] = resolve(content, path);
    const id = nextId();
    const input = h('input', {
      type: 'checkbox', id, checked: obj[key] !== false,
      on: { change: e => { obj[key] = e.target.checked; onEdit(); after && after(); } },
    });
    return h('label.switch', { for: id }, input, h('span.switch__ui', { 'aria-hidden': 'true' }), h('span', {}, label));
  }

  function renderFields(fields, base, onChange) {
    return h('div.fields', {}, fields.map(def => fieldEl(def, base, onChange)));
  }

  function fieldEl(def, base, onChange) {
    if (def.type === 'heading') {
      return h('div.subhead', {}, h('h2', {}, def.label),
        def.visibleKey ? visibilitySwitch(def.visibleKey, 'Show') : null);
    }
    const [obj, key] = resolve(base, def.key);
    const set = v => { obj[key] = v; onEdit(); onChange && onChange(); };
    const id = nextId();
    const cls = ['field', def.half && 'field--half', def.third && 'field--third',
      ['list', 'strings', 'image', 'projects'].includes(def.type) && 'field--full'].filter(Boolean).join(' ');
    const label = h('label.field__label', { for: id }, def.label);
    const hint = def.hint ? h('p.field__hint', {}, def.hint) : null;
    let control;

    switch (def.type) {
      case 'textarea':
      case 'rich': {
        const counter = def.max ? h('span.field__count') : null;
        const upd = v => counter && (counter.textContent = `${v.length} / ${def.max}`);
        control = autosize(h('textarea', {
          id, rows: def.rows || 3, maxlength: def.max, dir: def.dir, value: obj[key] ?? '',
          on: { input: e => { set(e.target.value); upd(e.target.value); } },
        }));
        upd(String(obj[key] ?? ''));
        if (counter) control = h('div.field__stack', {}, control, counter);
        break;
      }
      case 'number':
        control = h('input', {
          id, type: 'number', step: 'any', value: obj[key] ?? '',
          on: { input: e => set(e.target.value === '' ? '' : Number(e.target.value)) },
        });
        break;
      case 'color': {
        const text = h('input', { id, type: 'text', value: obj[key] || '', maxlength: 9, spellcheck: 'false' });
        const pick = h('input.color', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(obj[key]) ? obj[key] : '#6a1b1b', 'aria-label': `${def.label} picker` });
        pick.addEventListener('input', () => { text.value = pick.value; set(pick.value); });
        text.addEventListener('input', () => { if (/^#[0-9a-f]{6}$/i.test(text.value)) pick.value = text.value; set(text.value); });
        control = h('div.color-row', {}, pick, text);
        break;
      }
      case 'toggle': {
        const defaultOn = ['visible', 'inHero', 'inContact'].includes(key);
        const input = h('input', {
          type: 'checkbox', id, checked: defaultOn ? obj[key] !== false : !!obj[key],
          on: { change: e => set(e.target.checked) },
        });
        return h('div', { class: cls }, h('label.switch', { for: id }, input, h('span.switch__ui', { 'aria-hidden': 'true' }), h('span', {}, def.label)), hint);
      }
      case 'select': {
        const opts = def.options.includes(obj[key]) || !obj[key] ? def.options : [obj[key], ...def.options];
        control = h('select', { id, value: obj[key] ?? def.options[0], on: { change: e => set(e.target.value) } },
          opts.map(o => h('option', { value: o }, o)));
        if (obj[key] === undefined) obj[key] = def.options[0];
        break;
      }
      case 'image':
        control = imageField(id, obj[key], set);
        break;
      case 'video':
        control = videoField(id, obj[key], set);
        break;
      case 'strings':
        if (!Array.isArray(obj[key])) obj[key] = [];
        control = stringsField(def, obj[key], () => { onEdit(); onChange && onChange(); });
        label.removeAttribute('for');
        break;
      case 'list':
        if (!Array.isArray(obj[key])) obj[key] = [];
        control = listField(def, obj[key], () => { onEdit(); onChange && onChange(); });
        label.removeAttribute('for');
        break;
      case 'projects':
        control = projectsManager(def);
        label.removeAttribute('for');
        break;
      default: // text, url
        control = h('input', {
          id, type: 'text', value: obj[key] ?? '', maxlength: def.max, dir: def.dir,
          inputmode: def.type === 'url' ? 'url' : null, spellcheck: def.type === 'url' ? 'false' : null,
          placeholder: def.type === 'url' ? 'https://… or #section' : null,
          on: { input: e => set(e.target.value) },
        });
    }
    return h('div', { class: cls }, label, control, hint);
  }

  /* ---------- list of short texts ---------- */
  function stringsField(def, arr, changed) {
    const box = h('div', { class: def.inline ? 'strings strings--inline' : 'strings' });
    const draw = focusIndex => {
      box.replaceChildren(...arr.map((v, i) => {
        const input = def.multiline
          ? autosize(h('textarea', { rows: 2, value: v, 'aria-label': `${def.label} ${i + 1}` }))
          : h('input', { type: 'text', value: v, 'aria-label': `${def.label} ${i + 1}` });
        input.addEventListener('input', () => { arr[i] = input.value; changed(); });
        input.addEventListener('keydown', e => {
          if (e.key === 'Enter' && !def.multiline) { e.preventDefault(); arr.splice(i + 1, 0, ''); changed(); draw(i + 1); }
          if (e.key === 'Backspace' && input.value === '' && arr.length > 0) { e.preventDefault(); arr.splice(i, 1); changed(); draw(Math.max(0, i - 1)); }
        });
        return h('div.strings__row', {}, input,
          def.inline ? null : iconBtn('↑', 'Move up', i === 0, () => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; changed(); draw(); }),
          def.inline ? null : iconBtn('↓', 'Move down', i === arr.length - 1, () => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; changed(); draw(); }),
          iconBtn('✕', 'Remove', false, () => { arr.splice(i, 1); changed(); draw(); }, 'danger'));
      }), h('button.btn.btn--add', { type: 'button', on: { click: () => { arr.push(''); changed(); draw(arr.length - 1); } } }, `+ ${def.addLabel || 'Add'}`));
      if (focusIndex !== undefined) { const el = box.querySelectorAll('input, textarea')[focusIndex]; el && el.focus(); }
    };
    draw();
    return box;
  }

  function iconBtn(sym, label, disabled, fn, kind) {
    return h('button.icon-btn', { type: 'button', title: label, 'aria-label': label, disabled, class: kind ? `icon-btn--${kind}` : '', on: { click: fn } }, sym);
  }

  /* ---------- list of objects (projects, links, …) ---------- */
  function listField(def, arr, changed) {
    const box = h('div.list');
    const summary = item => String(item[def.itemLabel] || '').trim() || 'Untitled';
    const draw = () => {
      const cards = arr.map((item, i) => {
        const open = def.collapsed ? openItems.has(item) : !openItemsClosed.has(item);
        const title = h('span.item__title', {}, summary(item));
        const badge = def.hasVisible && item.visible === false ? h('span.badge', {}, 'hidden') : null;
        const body = h('div.item__body', { hidden: !open },
          renderFields(def.fields, item, () => {
            title.textContent = summary(item);
            if (def.hasVisible) draw.badges();
          }));
        const head = h('div.item__head', {},
          h('button.item__toggle', {
            type: 'button', 'aria-expanded': String(open),
            on: {
              click: e => {
                const now = body.hidden;
                body.hidden = !now;
                e.currentTarget.setAttribute('aria-expanded', String(now));
                if (def.collapsed) now ? openItems.add(item) : openItems.delete(item);
                else now ? openItemsClosed.delete(item) : openItemsClosed.add(item);
              },
            },
          }, h('span.item__num', {}, String(i + 1).padStart(2, '0')), title, h('span.badge-slot', {}, badge)),
          h('div.item__actions', {},
            iconBtn('↑', 'Move up', i === 0, () => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; changed(); draw(); }),
            iconBtn('↓', 'Move down', i === arr.length - 1, () => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; changed(); draw(); }),
            def.max && arr.length >= def.max ? null : iconBtn('⧉', 'Duplicate', false, () => {
              const copy = clone(item);
              arr.splice(i + 1, 0, copy); openItems.add(copy); changed(); draw();
            }),
            iconBtn('✕', 'Delete', false, () => {
              if (!confirm(`Delete "${summary(item)}"?`)) return;
              arr.splice(i, 1); changed(); draw();
            }, 'danger')));
        return h('div.item', { class: badge ? 'is-hidden' : '' }, head, body);
      });
      const canAdd = !def.max || arr.length < def.max;
      box.replaceChildren(...cards, canAdd ? h('button.btn.btn--add', {
        type: 'button',
        on: {
          click: () => {
            const item = clone(def.blank || {});
            arr.push(item); openItems.add(item); changed(); draw();
            const last = box.querySelectorAll('.item')[arr.length - 1];
            last && last.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const first = last && last.querySelector('.item__body input[type=text], .item__body textarea');
            first && setTimeout(() => first.select(), 300);
          },
        },
      }, `+ ${def.addLabel || 'Add'}`) : null);
    };
    draw.badges = () => {
      box.querySelectorAll(':scope > .item').forEach((el, i) => {
        const off = arr[i] && arr[i].visible === false;
        el.classList.toggle('is-hidden', off);
        el.querySelector('.badge-slot').replaceChildren(off ? h('span.badge', {}, 'hidden') : '');
      });
    };
    draw();
    return box;
  }
  const openItemsClosed = new WeakSet();

  /* ---------- image field ---------- */
  function imageField(id, value, set) {
    const thumb = h('div.img-field__thumb');
    const input = h('input', { id, type: 'text', value: value || '', placeholder: 'images/photo.jpg', spellcheck: 'false' });
    const showThumb = () => {
      const v = input.value.trim();
      thumb.replaceChildren(v ? h('img', { src: imgSrc(v), alt: '', on: { error: e => { e.target.replaceWith(h('span', {}, 'Not found')); } } }) : h('span', {}, 'No image'));
    };
    input.addEventListener('input', () => { set(input.value.trim()); showThumb(); });
    const choose = v => { input.value = v; set(v); showThumb(); };
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
    file.addEventListener('change', async () => {
      if (!file.files[0]) return;
      try { const r = await uploadFile(file.files[0]); choose(r.path); toast(`Uploaded ${r.name}`); }
      catch (err) { toast(err.message, 'err'); }
      file.value = '';
    });
    showThumb();
    return h('div.img-field', {}, thumb, h('div.img-field__side', {}, input,
      h('div.img-field__btns', {},
        h('button.btn.btn--ghost.btn--sm', { type: 'button', on: { click: () => file.click() } }, 'Upload new'),
        h('button.btn.btn--ghost.btn--sm', { type: 'button', on: { click: async () => { const p = await pickImage(); if (p) choose(p); } } }, 'Choose from library'),
        h('button.btn.btn--ghost.btn--sm', { type: 'button', on: { click: () => choose('') } }, 'Remove'),
        file)));
  }

  /** Big phone photos are resized in the browser before upload (max 2000px). */
  async function shrink(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1.5 * 1048576 || !window.createImageBitmap) return file;
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * scale), height: Math.round(bmp.height * scale) });
      canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(r => canvas.toBlob(r, file.type, 0.86));
      return blob && blob.size < file.size ? blob : file;
    } catch { return file; }
  }

  /** A YouTube / Vimeo link, or an MP4/WebM uploaded to /videos. */
  function videoField(id, value, set) {
    const input = h('input', { id, type: 'text', value: value || '', placeholder: 'https://youtu.be/…  or  videos/demo.mp4', spellcheck: 'false' });
    input.addEventListener('input', () => set(input.value.trim()));
    const file = h('input', { type: 'file', accept: 'video/mp4,video/webm', hidden: true });
    const btn = h('button.btn.btn--ghost.btn--sm', { type: 'button', on: { click: () => file.click() } }, 'Upload video');
    file.addEventListener('change', async () => {
      const f = file.files[0];
      if (!f) return;
      if (f.size > 40 * 1024 * 1024) { toast('Video is larger than 40 MB. Upload it to YouTube and paste the link.', 'err'); return; }
      btn.disabled = true; btn.textContent = 'Uploading…';
      try {
        const data = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(r.result);
          r.onerror = () => rej(new Error('Could not read the file.'));
          r.readAsDataURL(f);
        });
        const r = await fetch('/api/videos', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'X-Admin': '1', 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: f.name, data }),
        });
        const out = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(out.error || r.statusText);
        input.value = out.path; set(out.path);
        toast(`Uploaded ${out.name}. Save the project to use it.`);
        kickSync();
      } catch (err) { toast(err.message, 'err'); }
      btn.disabled = false; btn.textContent = 'Upload video';
      file.value = '';
    });
    return h('div.img-field__row', {}, input, btn, file);
  }

  async function uploadFile(file) {
    const small = await shrink(file);
    const data = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = () => rej(new Error('Could not read the file.'));
      r.readAsDataURL(small);
    });
    return api('POST', '/images', { name: file.name, data });
  }

  async function pickImage() {
    const dlg = $('#picker');
    const grid = $('#pickerGrid');
    const images = await api('GET', '/images');
    return new Promise(resolve => {
      let chosen = null;
      grid.replaceChildren(...(images.length ? images.map(img => h('button.gallery__item', {
        type: 'button', value: 'pick',
        on: { click: () => { chosen = img.path; dlg.close(); } },
      }, h('img', { src: imgSrc(img.path), alt: '', loading: 'lazy' }), h('span', {}, img.name))) : [h('p.empty', {}, 'No images yet. Use "Upload new".')]));
      dlg.addEventListener('close', () => resolve(chosen), { once: true });
      dlg.showModal();
    });
  }

  /* ================= tool pages ================= */

  /* ================= projects manager (saved through /api/projects) ================= */

  /**
   * Project cards are saved on the server immediately, so the copy kept in
   * `content` and the "last saved" snapshot are both updated. Other unsaved
   * edits on the page stay unsaved.
   */
  function syncProjects(items) {
    if (!content.projects || typeof content.projects !== 'object') content.projects = {};
    content.projects.items = clone(items);
    const saved = JSON.parse(savedJSON || '{}');
    if (!saved.projects || typeof saved.projects !== 'object') saved.projects = {};
    saved.projects.items = clone(items);
    savedJSON = JSON.stringify(saved);
    onEdit();
  }

  function projectsManager(def) {
    const box = h('div.pm');
    const list = h('div.pm__list', { 'aria-live': 'polite' });
    const count = h('span.pm__count');
    const search = h('input.pm__search', { type: 'search', placeholder: 'Search projects…', 'aria-label': 'Search projects' });
    let items = [];
    let busy = false;
    let flashId = null;

    const run = async (fn) => {
      if (busy) return;
      busy = true; box.classList.add('is-busy');
      try { await fn(); } catch (err) { toast(err.message, 'err'); }
      busy = false; box.classList.remove('is-busy');
    };
    const apply = r => { items = r.items || r; syncProjects(items); draw(); };

    function cover(p) {
      if (p.image) return h('div.pm__thumb', {}, h('img', { src: imgSrc(p.image), alt: '', loading: 'lazy', on: { error: e => e.target.remove() } }));
      const words = String(p.title || '').trim().split(/\s+/);
      const ini = p.initials || (words.length > 1 ? (words[0][0] + words[1][0]).toUpperCase() : (words[0] || '·').slice(0, 2));
      return h('div.pm__thumb.pm__thumb--ini', {}, h('span', {}, ini));
    }

    function row(p, i, filtered) {
      const links = [p.codeUrl && 'Code', p.liveUrl && 'Live demo', !p.codeUrl && !p.liveUrl && p.privateNote && p.privateNote].filter(Boolean);
      return h('article.pm__row', { class: [p.visible === false && 'is-hidden', p.id === flashId && 'is-new'].filter(Boolean).join(' '), 'data-id': p.id },
        cover(p),
        h('div.pm__info', {},
          h('div.pm__title', {}, h('span.pm__num', {}, String(i + 2).padStart(2, '0')), h('strong', {}, p.title),
            p.visible === false ? h('span.badge', {}, 'hidden') : null),
          p.tags ? h('p.pm__tags', {}, p.tags) : null,
          h('div.pm__meta', {},
            String(p.categories || '').split(/\s+/).filter(Boolean).map(c => h('span.pm__chip', {}, c)),
            links.map(l => h('span.pm__link', {}, l)))),
        h('div.pm__actions', {},
          h('button.btn.btn--ghost.btn--sm', { type: 'button', on: { click: () => openForm(p) } }, 'Edit'),
          h('button.btn.btn--ghost.btn--sm', {
            type: 'button', title: p.visible === false ? 'Show on the site' : 'Hide from the site',
            on: { click: () => run(async () => { apply(await api('PUT', `/projects/${p.id}`, { ...p, visible: p.visible === false })); toast(p.visible === false ? `"${p.title}" is visible again` : `"${p.title}" is hidden from the site`); }) },
          }, p.visible === false ? 'Show' : 'Hide'),
          iconBtn('↑', 'Move up', filtered || i === 0, () => move(i, -1)),
          iconBtn('↓', 'Move down', filtered || i === items.length - 1, () => move(i, 1)),
          iconBtn('✕', `Delete ${p.title}`, false, () => remove(p), 'danger')));
    }

    function draw() {
      const q = search.value.trim().toLowerCase();
      const shown = items.map((p, i) => [p, i]).filter(([p]) => !q || `${p.title} ${p.tags} ${p.categories}`.toLowerCase().includes(q));
      const hidden = items.filter(p => p.visible === false).length;
      count.textContent = `${items.length} project${items.length === 1 ? '' : 's'}${hidden ? ` · ${hidden} hidden` : ''}`;
      fill(list, shown.length ? shown.map(([p, i]) => row(p, i, !!q))
        : h('p.empty', {}, items.length ? 'No project matches your search.' : 'No projects yet. Press "Add project" to create your first one.'));
      if (flashId) {
        const el = list.querySelector(`[data-id="${flashId}"]`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        flashId = null;
      }
    }

    function move(i, dir) {
      const ids = items.map(p => p.id);
      [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
      run(async () => apply(await api('POST', '/projects/reorder', { ids })));
    }

    function remove(p) {
      if (!confirm(`Delete "${p.title}"?\nIt will be removed from your site right away.`)) return;
      run(async () => {
        const r = await api('DELETE', `/projects/${p.id}`);
        apply(r);
        toast(`"${p.title}" deleted`, 'ok', {
          label: 'Undo',
          fn: () => run(async () => {
            const back = await api('POST', '/projects', { project: { ...r.project, allowDuplicate: true }, position: r.position });
            flashId = back.project.id; apply(back); toast(`"${p.title}" restored`);
          }),
        });
      });
    }

    /** Add (no project given) or edit form, in a dialog. */
    function openForm(existing) {
      const draft = clone(existing || def.blank || {});
      const start = JSON.stringify(draft);
      const err = h('p.form-error', { role: 'alert' });
      const submit = h('button.btn.btn--primary', { type: 'submit' }, existing ? 'Save changes' : 'Add project');
      const dlg = h('dialog.modal.modal--form', { 'aria-label': existing ? 'Edit project' : 'Add a project' });
      const close = () => dlg.close();
      const form = h('form.modal__box', {
        novalidate: true,
        on: {
          submit: async e => {
            e.preventDefault();
            err.textContent = '';
            if (!String(draft.title || '').trim()) {
              err.textContent = 'Please give the project a title.';
              const t = form.querySelector('input[type=text]'); t && t.focus();
              return;
            }
            submit.disabled = true; submit.textContent = existing ? 'Saving…' : 'Adding…';
            try {
              const r = existing
                ? await api('PUT', `/projects/${existing.id}`, draft)
                : await api('POST', '/projects', { project: draft });
              flashId = r.project.id;
              apply(r);
              dlg.close();
              toast(existing ? `"${r.project.title}" updated on your site` : `"${r.project.title}" added to your site`);
            } catch (ex) {
              err.textContent = ex.message;
              submit.disabled = false; submit.textContent = existing ? 'Save changes' : 'Add project';
            }
          },
        },
      },
      h('header.modal__head', {}, h('h2', {}, existing ? `Edit "${existing.title}"` : 'Add a project'),
        h('button.btn.btn--ghost.btn--sm', { type: 'button', on: { click: close } }, 'Close')),
      renderFields(def.fields, draft),
      err,
      h('div.actions.modal__foot', {}, h('button.btn.btn--ghost', { type: 'button', on: { click: close } }, 'Cancel'), submit));
      dlg.append(form);
      dlg.addEventListener('cancel', e => { if (JSON.stringify(draft) !== start && !confirm('Close without saving this project?')) e.preventDefault(); });
      dlg.addEventListener('close', () => dlg.remove());
      document.body.append(dlg);
      dlg.showModal();
      const first = form.querySelector('input[type=text]');
      if (first) { first.focus(); if (!existing) first.select(); }
    }

    search.addEventListener('input', draw);
    box.append(
      h('div.pm__bar', {},
        h('button.btn.btn--primary', { type: 'button', on: { click: () => openForm(null) } }, `+ ${def.addLabel || 'Add project'}`),
        search, count),
      list);

    // show what we have, then load the real list (with ids) from the server
    items = Array.isArray(content.projects && content.projects.items) ? content.projects.items : [];
    draw();
    run(async () => apply(await api('GET', '/projects')));
    return box;
  }

  const TOOLS = {
    async inbox() {
      setTitle('Messages');
      const page = $('#page');
      const tabs = h('div.tabs', { role: 'group', 'aria-label': 'Message folders' });
      const box = h('div.inbox');
      const opened = new Set();
      let msgs = [];
      let view = 'inbox';

      const patch = async (m, data) => {
        try { Object.assign(m, await api('PATCH', `/messages/${m.id}`, data)); } catch (err) { toast(err.message, 'err'); }
        draw(); refreshUnread();
      };

      function card(m) {
        const open = opened.has(m.id);
        const body = h('div.mail__body', { hidden: !open },
          h('dl.mail__meta', {},
            h('dt', {}, 'From'), h('dd', {}, `${m.name} `, h('a', { href: `mailto:${m.email}` }, `<${m.email}>`)),
            m.type ? h('dt', {}, 'About') : null, m.type ? h('dd', {}, m.type) : null,
            h('dt', {}, 'Received'), h('dd', {}, fmtDate(m.date))),
          h('p.mail__text', {}, m.message),
          h('div.actions', {},
            h('a.btn.btn--primary.btn--sm', { href: `mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.type || 'your message'}`)}&body=${encodeURIComponent(`Hi ${m.name},\n\n`)}` }, 'Reply by email'),
            h('button.btn.btn--ghost.btn--sm', { type: 'button', on: { click: () => { opened.delete(m.id); patch(m, { read: false }); } } }, 'Mark as unread'),
            h('button.btn.btn--ghost.btn--sm', { type: 'button', on: { click: () => patch(m, { starred: !m.starred }) } }, m.starred ? '☆ Unstar' : '★ Star'),
            h('button.btn.btn--ghost.btn--sm', { type: 'button', on: { click: () => patch(m, { archived: !m.archived }) } }, m.archived ? 'Move to inbox' : 'Archive'),
            h('button.btn.btn--ghost.btn--sm.btn--danger', {
              type: 'button',
              on: {
                click: async () => {
                  if (!confirm(`Delete the message from ${m.name}? This cannot be undone.`)) return;
                  try { await api('DELETE', `/messages/${m.id}`); msgs = msgs.filter(x => x !== m); toast('Message deleted'); } catch (err) { toast(err.message, 'err'); }
                  draw(); refreshUnread();
                },
              },
            }, 'Delete')));
        const head = h('button.mail__head', {
          type: 'button', 'aria-expanded': String(open),
          on: {
            click: () => {
              if (opened.has(m.id)) opened.delete(m.id); else opened.add(m.id);
              if (!m.read && opened.has(m.id)) patch(m, { read: true }); else draw();
            },
          },
        },
        h('span.mail__dot', { 'aria-label': m.read ? null : 'unread' }),
        h('span.mail__from', {}, m.name, m.starred ? h('span.mail__star', { 'aria-label': 'starred' }, ' ★') : null),
        m.type ? h('span.mail__type', {}, m.type) : h('span'),
        h('span.mail__date', {}, fmtDate(m.date)),
        h('span.mail__preview', {}, m.message.replace(/\s+/g, ' ').slice(0, 140)));
        return h('article.mail', { class: m.read ? '' : 'is-unread' }, head, body);
      }

      function draw() {
        const groups = {
          inbox: msgs.filter(m => !m.archived),
          starred: msgs.filter(m => m.starred),
          archived: msgs.filter(m => m.archived),
        };
        const unread = groups.inbox.filter(m => !m.read).length;
        const labels = { inbox: `Inbox${unread ? ` (${unread} new)` : ''}`, starred: 'Starred', archived: 'Archived' };
        tabs.replaceChildren(...Object.keys(groups).map(k => h('button', {
          type: 'button', 'aria-pressed': String(view === k), class: view === k ? 'is-on' : '',
          on: { click: () => { view = k; draw(); } },
        }, labels[k], h('small', {}, groups[k].length))));
        const list = groups[view];
        fill(box, list.length ? list.map(card) : h('p.empty', {},
          view === 'inbox' ? 'No messages yet. When someone sends the form on your site, it appears here.'
            : view === 'starred' ? 'No starred messages.' : 'No archived messages.'));
      }

      fill(page,
        h('div.page__intro', {},
          h('p', {}, 'Collaboration requests sent from the form on your site. They are private: saved on this computer only and never published.'),
          h('button.btn.btn--ghost.btn--sm', { type: 'button', on: { click: () => load(true) } }, 'Refresh')),
        content.messages && content.messages.visible === false
          ? h('div.card.note.note--warn', {}, h('p', {}, 'The message form is hidden on your site, so no new messages can arrive.'),
            h('a.btn.btn--ghost.btn--sm', { href: '#/messages' }, 'Open form settings'))
          : null,
        tabs, box);

      async function load(manual) {
        try { msgs = await api('GET', '/messages'); } catch (err) { toast(err.message, 'err'); return; }
        draw(); refreshUnread();
        if (manual) toast('Messages updated');
      }
      load();
    },

    async images() {
      setTitle('Images');
      const page = $('#page');
      const grid = h('div.gallery');
      const input = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
      const drop = h('div.drop', { tabindex: '0', role: 'button', on: { click: () => input.click(), keydown: e => (e.key === 'Enter' || e.key === ' ') && input.click() } },
        h('strong', {}, 'Drop images here or click to upload'),
        h('span', {}, 'JPG, PNG, WebP, GIF or SVG, up to 8 MB. Large photos are resized automatically.'), input);
      const uploadAll = async files => {
        for (const f of files) {
          try { const r = await uploadFile(f); toast(`Uploaded ${r.name}`); } catch (err) { toast(`${f.name}: ${err.message}`, 'err'); }
        }
        load();
      };
      input.addEventListener('change', () => { uploadAll([...input.files]); input.value = ''; });
      drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('is-over'); });
      drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
      drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('is-over'); uploadAll([...e.dataTransfer.files]); });

      async function load() {
        const images = await api('GET', '/images');
        grid.replaceChildren(...(images.length ? images.map(img => h('div.gallery__item', {},
          h('img', { src: `${imgSrc(img.path)}?t=${Date.parse(img.date)}`, alt: '', loading: 'lazy' }),
          h('span', {}, img.name), h('small', {}, fmtSize(img.size)),
          h('div.gallery__btns', {},
            h('button.btn.btn--ghost.btn--sm', { type: 'button', on: { click: () => { navigator.clipboard.writeText(img.path); toast('Path copied'); } } }, 'Copy path'),
            h('button.btn.btn--ghost.btn--sm.btn--danger', {
              type: 'button',
              on: {
                click: async () => {
                  const used = await api('GET', `/images/${encodeURIComponent(img.name)}/usage`);
                  const msg = used.length ? `"${img.name}" is used in: ${used.join(', ')}.\nDelete it anyway?` : `Delete "${img.name}"?`;
                  if (!confirm(msg)) return;
                  try { await api('DELETE', `/images/${encodeURIComponent(img.name)}`); toast('Image deleted'); load(); } catch (err) { toast(err.message, 'err'); }
                },
              },
            }, 'Delete')))) : [h('p.empty', {}, 'No images yet.')]));
      }
      fill(page, h('div.page__intro', {}, h('p', {}, 'All pictures in the /images folder. Upload here, then pick them in any image field.')), drop, grid);
      load();
    },

    async backups() {
      setTitle('Backups');
      const page = $('#page');
      const list = h('div.card.rows');
      fill(page, h('div.page__intro', {}, h('p', {}, 'A copy of your content is kept every time you save (last 30). Restoring also makes a backup of the current version first.')), list);
      const items = await api('GET', '/backups');
      list.replaceChildren(...(items.length ? items.map(b => h('div.row', {},
        h('div', {}, h('strong', {}, fmtDate(b.date)), h('small', {}, fmtSize(b.size))),
        h('button.btn.btn--ghost.btn--sm', {
          type: 'button',
          on: {
            click: async () => {
              if (!confirm(`Restore the version from ${fmtDate(b.date)}?${isDirty() ? '\nYour unsaved changes will be lost.' : ''}`)) return;
              try {
                await api('POST', `/backups/${encodeURIComponent(b.id)}/restore`);
                content = await api('GET', '/content'); savedJSON = JSON.stringify(content);
                buildSideNav(); onEdit(); toast('Version restored and site rebuilt'); TOOLS.backups();
              } catch (err) { toast(err.message, 'err'); }
            },
          },
        }, 'Restore'))) : [h('p.empty', {}, 'No backups yet. They appear after your first save.')]));
    },

    async publish() {
      setTitle('Publish');
      const page = $('#page');
      fill(page, h('p.empty', {}, 'Checking git…'));
      let st;
      try { st = await api('GET', '/publish'); } catch (err) { fill(page, h('p.empty', {}, err.message)); return; }
      if (!st.repo) {
        fill(page, h('div.card.note', {}, h('h2', {}, 'Not a git repository'), h('p', {}, 'Run "git init" in the portfolio folder to enable publishing.')));
        return;
      }
      const log = h('pre.log', { hidden: true });
      const msg = h('input', { type: 'text', id: 'commitMsg', value: 'Update portfolio content', maxlength: 200 });
      const btn = h('button.btn.btn--primary', {
        type: 'button',
        on: {
          click: async () => {
            if (isDirty() && !confirm('You have unsaved changes. They will NOT be published. Continue?')) return;
            btn.disabled = true; btn.textContent = 'Publishing…';
            try {
              const r = await api('POST', '/publish', { message: msg.value });
              log.hidden = false; log.textContent = r.log.join('\n');
              toast(r.pushed ? 'Published to GitHub' : 'Saved in git (not pushed)');
            } catch (err) { log.hidden = false; log.textContent = err.message; toast('Publish failed', 'err'); }
            btn.disabled = false; btn.textContent = st.remote ? 'Publish now' : 'Commit';
            refreshSync();
          },
        },
      }, st.remote ? 'Publish now' : 'Commit');

      fill(page, 
        h('div.page__intro', {}, h('p', {}, syncInfo.auto
          ? 'Every change you save is published to GitHub by itself, and the live site updates about a minute later. Use this page to check it or publish by hand.'
          : 'Saving updates the site on this computer. Publishing sends it to GitHub so the live site changes too.')),
        isDirty() ? h('div.card.note.note--warn', {}, h('p', {}, 'You have unsaved changes. '), h('button.btn.btn--primary.btn--sm', { type: 'button', on: { click: async () => { await save(); TOOLS.publish(); } } }, 'Save first')) : null,
        h('div.card', {},
          h('dl.facts', {},
            h('dt', {}, 'Branch'), h('dd', {}, st.branch),
            h('dt', {}, 'GitHub remote'), h('dd', {}, st.remote || 'not connected'),
            h('dt', {}, 'Changed files'), h('dd', {}, st.changes.length ? st.changes.length : 'none'),
            st.unpushed ? h('dt', {}, 'Commits waiting to push') : null, st.unpushed ? h('dd', {}, st.unpushed) : null),
          st.changes.length ? h('ul.changes', {}, st.changes.map(c => h('li', {}, h('code', {}, c.code), c.file))) : null,
          h('div.field', {}, h('label.field__label', { for: 'commitMsg' }, 'What changed?'), msg),
          h('div.actions', {}, btn),
          log),
        st.remote ? null : h('div.card.note', {},
          h('h2', {}, 'Connect to GitHub to go live'),
          h('ol', {},
            h('li', {}, 'Create a repository on GitHub, for example soulafmaimounabelarbi-collab.github.io'),
            h('li', {}, 'In the portfolio folder run: ', h('code', {}, 'git remote add origin https://github.com/USER/REPO.git')),
            h('li', {}, 'On GitHub open Settings → Pages and choose the main branch.'),
            h('li', {}, 'Come back here and press Publish.'))));
    },

    account() {
      setTitle('Account');
      const page = $('#page');
      const cur = h('input', { type: 'password', id: 'pwCur', autocomplete: 'current-password' });
      const nw = h('input', { type: 'password', id: 'pwNew', autocomplete: 'new-password', minlength: 8 });
      const rep = h('input', { type: 'password', id: 'pwRep', autocomplete: 'new-password', minlength: 8 });
      const form = h('form.card', {
        on: {
          submit: async e => {
            e.preventDefault();
            if (nw.value !== rep.value) return toast('The new passwords are different.', 'err');
            try { await api('POST', '/password', { current: cur.value, next: nw.value }); form.reset(); toast('Password changed'); }
            catch (err) { toast(err.message, 'err'); }
          },
        },
      },
      h('h2', {}, 'Change password'),
      session.envPassword ? h('p.field__hint', {}, 'Your password comes from the ADMIN_PASSWORD setting on the server. Change it there.') : null,
      h('div.fields', {},
        h('div.field.field--full', {}, h('label.field__label', { for: 'pwCur' }, 'Current password'), cur),
        h('div.field.field--half', {}, h('label.field__label', { for: 'pwNew' }, 'New password (8+ characters)'), nw),
        h('div.field.field--half', {}, h('label.field__label', { for: 'pwRep' }, 'Repeat new password'), rep)),
      h('div.actions', {}, h('button.btn.btn--primary', { type: 'submit', disabled: session.envPassword }, 'Change password')));
      fill(page, form, h('div.card', {},
        h('h2', {}, 'Session'),
        h('p', {}, 'You stay logged in for 12 hours on this browser.'),
        h('div.actions', {},
          h('button.btn.btn--ghost', { type: 'button', on: { click: async () => { await api('POST', '/rebuild'); toast('index.html rebuilt'); } } }, 'Rebuild site from saved content'),
          h('button.btn.btn--ghost.btn--danger', {
            type: 'button',
            on: { click: async () => { if (isDirty() && !confirm('Log out and lose unsaved changes?')) return; await api('POST', '/logout'); content = null; savedJSON = ''; showGate('login'); } },
          }, 'Log out'))));
    },
  };

  /* ================= save / discard ================= */

  async function save() {
    if (!isDirty()) return;
    const btn = $('#saveBtn');
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      await api('PUT', '/content', content);
      savedJSON = JSON.stringify(content);
      toast(syncInfo.auto && syncInfo.remote ? 'Saved. Publishing it to your live site…' : 'Saved. Use Publish to update the live site.');
    } catch (err) {
      toast(`Not saved: ${err.message}`, 'err');
    }
    btn.textContent = 'Save';
    onEdit();
  }

  $('#saveBtn').addEventListener('click', save);
  $('#discardBtn').addEventListener('click', () => {
    if (!confirm('Throw away all unsaved changes?')) return;
    content = JSON.parse(savedJSON);
    buildSideNav(); route(); onEdit();
  });
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
  });
  window.addEventListener('beforeunload', e => { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } });

  /* ================= live preview ================= */

  let previewTimer = 0;
  function schedulePreview() {
    if (!previewOn) return;
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => refreshPreview(false), 450);
  }

  async function refreshPreview(jump) {
    const frame = $('#previewFrame');
    let y = 0;
    try { y = frame.contentWindow.scrollY; } catch { /* first load */ }
    let html;
    try { html = await api('POST', '/preview', content); } catch { return; }
    const section = SCHEMA.find(s => s.id === pageId);
    frame.onload = () => {
      const w = frame.contentWindow, d = w.document;
      d.documentElement.style.scrollBehavior = 'auto';
      d.querySelectorAll('.reveal').forEach(el => el.classList.add('in'));
      // keep in-page links inside the preview
      d.addEventListener('click', e => {
        const a = e.target.closest('a[href^="#"]');
        if (!a) return;
        e.preventDefault();
        const t = d.getElementById(a.getAttribute('href').slice(1));
        if (t) w.scrollTo(0, t.getBoundingClientRect().top + w.scrollY - 70);
      });
      // scroll only the frame (scrollIntoView would also scroll the admin page)
      const target = jump && section && d.getElementById(section.anchor);
      w.scrollTo(0, target ? target.getBoundingClientRect().top + w.scrollY - 70 : y);
    };
    // srcdoc pages resolve links against /admin/, so point them at the site root
    frame.srcdoc = html.replace('<base href="/">', `<base href="${location.origin}/">`);
  }

  $('#previewBtn').addEventListener('click', () => {
    previewOn = !previewOn;
    $('#previewBtn').setAttribute('aria-pressed', String(previewOn));
    $('#preview').hidden = !previewOn;
    $('#app').classList.toggle('with-preview', previewOn);
    if (previewOn) refreshPreview(true);
  });
  document.querySelectorAll('.preview__sizes button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.preview__sizes button').forEach(x => x.classList.toggle('is-on', x === b));
    $('#previewFrame').style.width = b.dataset.w;
  }));

  boot().catch(err => {
    document.body.replaceChildren(h('p.empty', {}, `Cannot reach the admin server: ${err.message}`));
  });
})();
