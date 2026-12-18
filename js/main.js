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

/* ---------- footer year ---------- */
document.getElementById('year').textContent = new Date().getFullYear();
