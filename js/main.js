(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- nav: shadow on scroll + mobile menu ---------- */
  const nav = document.getElementById('nav');
  const burger = document.getElementById('burger');
  const links = document.querySelectorAll('.nav__links a');

  const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 10);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  const closeMenu = () => {
    nav.classList.remove('open');
    burger.setAttribute('aria-expanded', 'false');
    burger.setAttribute('aria-label', 'Open menu');
  };
  burger.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  });
  links.forEach(a => a.addEventListener('click', closeMenu));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });

  /* ---------- project filters ---------- */
  const filterBtns = document.querySelectorAll('.filter');
  const cards = document.querySelectorAll('#projectGrid .project');
  filterBtns.forEach(btn => btn.addEventListener('click', () => {
    const wanted = btn.dataset.filter.split(' ');
    filterBtns.forEach(b => {
      b.classList.toggle('is-active', b === btn);
      b.setAttribute('aria-pressed', String(b === btn));
    });
    cards.forEach(card => {
      const cats = card.dataset.cat.split(' ');
      const show = wanted.includes('all') || wanted.some(w => cats.includes(w));
      card.classList.toggle('is-hidden', !show);
      if (show) card.classList.add('in');
    });
  }));

  /* ---------- counters ---------- */
  const runCount = el => {
    const end = parseFloat(el.dataset.count);
    if (reduceMotion) { el.textContent = end; return; }
    const dur = 1200, t0 = performance.now();
    const tick = t => {
      const p = Math.min((t - t0) / dur, 1);
      el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  /* ---------- reveal on scroll, counters, active nav link ---------- */
  const revealEls = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    revealEls.forEach(el => el.classList.add('in'));
    return;
  }

  const io = new IntersectionObserver((entries, obs) => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      en.target.classList.add('in');
      obs.unobserve(en.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  revealEls.forEach(el => io.observe(el));

  const co = new IntersectionObserver((entries, obs) => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      runCount(en.target);
      obs.unobserve(en.target);
    });
  }, { threshold: 0.6 });
  document.querySelectorAll('[data-count]').forEach(el => co.observe(el));

  const sections = [...links].map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean);
  const spy = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + en.target.id));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  sections.forEach(s => spy.observe(s));

})();

/* ---------- collaboration message form ---------- */
document.querySelectorAll('.msg__form').forEach(form => {
  const status = form.querySelector('.msg__status');
  const btn = form.querySelector('button[type="submit"]');
  const say = (msg, kind) => {
    status.textContent = msg;
    status.className = 'msg__status' + (kind ? ' is-' + kind : '');
  };

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form));
    const ok = () => { form.reset(); say(form.dataset.ok || 'Thank you! Your message was sent.', 'ok'); };
    // hidden field filled in: a spam bot, pretend it worked
    if (data.website) return ok();
    delete data.website;
    const endpoint = form.dataset.endpoint;
    // FormSubmit (formsubmit.co) emails the message: give it a clear subject and layout
    if (/^https:\/\/formsubmit\.co\//i.test(endpoint)) {
      Object.assign(data, {
        _subject: `New collaboration request from ${data.name}${data.type ? ' (' + data.type + ')' : ''}`,
        _template: 'table',
      });
    }
    btn.disabled = true;
    say('Sending…');
    // the email service can take up to a minute: tell the visitor it is still working
    const slow = setTimeout(() => say('Still sending… this can take up to a minute, please keep this page open.'), 6000);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
      });
      const out = await res.json().catch(() => ({}));
      // FormSubmit answers { success: "false", message } when it refuses a message
      if (!res.ok || String(out.success) === 'false') throw new Error(out.error || 'failed');
      form.reset();
      say(form.dataset.ok || 'Thank you! Your message was sent.', 'ok');
    } catch (err) {
      const reason = err.message && err.message !== 'failed' && !/fetch|network/i.test(err.message) ? err.message + ' ' : '';
      say(reason + (form.dataset.err || 'The message could not be sent.'), 'err');
    }
    clearTimeout(slow);
    btn.disabled = false;
  });
});

/* ---------- project "See details": window with carousel + video, and a lightbox ---------- */
(() => {
  const dataEl = document.getElementById('projectData');
  const dlg = document.getElementById('projectDialog');
  const lb = document.getElementById('lightbox');
  if (!dataEl || !dlg || !lb || typeof dlg.showModal !== 'function') return;
  let projects = [];
  try { projects = JSON.parse(dataEl.textContent); } catch { return; }
  const byId = new Map(projects.map(p => [p.id, p]));

  const $ = (sel, root = dlg) => root.querySelector(sel);
  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    Object.assign(n, props);
    n.append(...kids.filter(k => k != null));
    return n;
  };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const carousel = $('.carousel'), track = $('.carousel__track'), thumbs = $('.carousel__thumbs');
  const count = $('.carousel__count'), prev = $('.carousel__btn--prev'), next = $('.carousel__btn--next');
  let current = null;
  let index = 0;

  function open(id) {
    const p = byId.get(id);
    if (!p) return;
    current = p;
    index = 0;
    $('.pd__num').textContent = p.num;
    const title = $('.pd__title');
    title.textContent = p.title;
    if (p.sub) title.append(' ', el('span', { lang: 'ar', textContent: p.sub }));
    $('.pd__tags').textContent = p.tags || '';

    // p.html and p.bullets are escaped by the site generator (admin/lib/render.js)
    const textBox = $('.pd__text');
    textBox.innerHTML = p.html;
    if (p.bullets.length) {
      const ul = el('ul');
      p.bullets.forEach(b => { const li = el('li'); li.innerHTML = b; ul.append(li); });
      textBox.append(ul);
    }

    const n = p.images.length;
    track.replaceChildren(...p.images.map((im, i) => {
      const btn = el('button', { type: 'button', ariaLabel: `View image ${i + 1} full screen` },
        el('img', { src: im.src, alt: im.caption || `${p.title}, image ${i + 1}`, loading: i ? 'lazy' : 'eager', decoding: 'async' }));
      btn.addEventListener('click', () => openLightbox(i));
      const fig = el('figure', { className: 'carousel__slide' }, btn, im.caption ? el('figcaption', { textContent: im.caption }) : null);
      fig.setAttribute('role', 'group');
      fig.setAttribute('aria-roledescription', 'slide');
      fig.setAttribute('aria-label', `${i + 1} of ${n}`);
      return fig;
    }));
    thumbs.replaceChildren(...p.images.map((im, i) => {
      const b = el('button', { type: 'button', ariaLabel: `Show image ${i + 1}` }, el('img', { src: im.src, alt: '', loading: 'lazy' }));
      b.addEventListener('click', () => go(i));
      return b;
    }));
    carousel.classList.toggle('is-single', n < 2);
    carousel.classList.toggle('is-empty', !n);

    const vbox = $('.pd__video');
    const videos = p.videos || [];
    vbox.replaceChildren(...videos.map((v, i) => {
      const label = v.caption || (videos.length > 1 ? `Video ${i + 1}` : 'Video demo');
      let player;
      if (v.kind === 'file') {
        player = el('video', { src: v.src, controls: true, preload: 'metadata', playsInline: true });
        if (n && videos.length === 1) player.poster = p.images[0].src;
      } else if (v.kind === 'embed') {
        player = el('iframe', { src: v.src, title: `${p.title}: ${label}`, allowFullscreen: true });
        player.allow = 'accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen';
        player.referrerPolicy = 'strict-origin-when-cross-origin';
      } else {
        player = el('a', { href: v.src, target: '_blank', rel: 'noopener', className: 'btn btn--outline btn--sm', textContent: 'Watch the video ↗' });
      }
      return el('figure', { className: 'pd__vid' }, el('h3', { textContent: label }), player);
    }));
    $('.pd__grid').classList.toggle('no-video', !videos.length);
    $('.pd__grid').classList.toggle('many-videos', videos.length > 1);

    const links = $('.pd__links');
    links.replaceChildren(...p.links.filter(l => l.href).map(l =>
      el('a', { href: l.href, target: '_blank', rel: 'noopener', className: l.live ? 'is-live' : '', textContent: l.label })));
    if (p.note) links.append(el('span', { className: 'project__private', textContent: p.note }));

    dlg.showModal();
    dlg.scrollTop = 0;
    track.scrollLeft = 0;
    update();
  }

  const slideWidth = () => track.clientWidth || 1;
  function go(i, animate = true) {
    if (!current) return;
    index = Math.max(0, Math.min(current.images.length - 1, i));
    track.scrollTo({ left: index * slideWidth(), behavior: animate && !reduce.matches ? 'smooth' : 'instant' });
    update();
  }
  function update() {
    const n = current ? current.images.length : 0;
    count.textContent = n ? `${index + 1} / ${n}` : '';
    prev.disabled = index <= 0;
    next.disabled = index >= n - 1;
    [...thumbs.children].forEach((b, i) => b.setAttribute('aria-current', String(i === index)));
    const t = thumbs.children[index];
    if (t) thumbs.scrollTo({ left: t.offsetLeft - (thumbs.clientWidth - t.clientWidth) / 2 });
  }

  prev.addEventListener('click', () => go(index - 1));
  next.addEventListener('click', () => go(index + 1));
  // swiping / scrolling the track moves the counter and thumbnails along
  let raf = 0;
  track.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const i = Math.round(track.scrollLeft / slideWidth());
      if (current && i !== index && i >= 0 && i < current.images.length) { index = i; update(); }
    });
  }, { passive: true });
  dlg.addEventListener('keydown', e => {
    if (e.target.closest('video, iframe, a, input, textarea')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1); }
  });
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
  // closing stops the video
  dlg.addEventListener('close', () => { $('.pd__video').replaceChildren(); current = null; });
  addEventListener('resize', () => { if (dlg.open) go(index, false); });

  /* lightbox */
  const lbImg = lb.querySelector('img'), lbCap = lb.querySelector('figcaption'), lbCount = lb.querySelector('.lb__count');
  const lbPrev = lb.querySelector('.lb__btn--prev'), lbNext = lb.querySelector('.lb__btn--next');
  let lbIndex = 0;
  function showLb() {
    const ims = current.images, im = ims[lbIndex];
    lbImg.src = im.src;
    lbImg.alt = im.caption || `${current.title}, image ${lbIndex + 1}`;
    lbCap.textContent = im.caption || '';
    lbCount.textContent = `${lbIndex + 1} / ${ims.length}`;
    lbPrev.disabled = lbIndex <= 0;
    lbNext.disabled = lbIndex >= ims.length - 1;
    lb.classList.toggle('is-single', ims.length < 2);
  }
  function openLightbox(i) { lbIndex = i; showLb(); lb.showModal(); }
  function lbGo(d) {
    const i = lbIndex + d;
    if (!current || i < 0 || i >= current.images.length) return;
    lbIndex = i;
    showLb();
  }
  lbPrev.addEventListener('click', () => lbGo(-1));
  lbNext.addEventListener('click', () => lbGo(1));
  lb.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); lbGo(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); lbGo(-1); }
  });
  let startX = null, swiped = false;
  lb.addEventListener('pointerdown', e => { startX = e.clientX; swiped = false; });
  lb.addEventListener('pointerup', e => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 50) { swiped = true; lbGo(dx < 0 ? 1 : -1); }
  });
  lb.addEventListener('click', e => {
    if (swiped) { swiped = false; return; }
    if (e.target === lb || e.target.closest('[data-close]')) lb.close();
  });
  // the carousel follows the image the visitor ended on
  lb.addEventListener('close', () => { if (current) go(lbIndex, false); });

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-details]');
    if (!b || b.closest('dialog')) return;
    e.preventDefault();
    open(b.dataset.details);
  });
})();

/* ---------- footer year ---------- */
document.getElementById('year').textContent = new Date().getFullYear();
