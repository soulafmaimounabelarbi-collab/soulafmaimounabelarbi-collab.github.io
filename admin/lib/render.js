'use strict';
/*
 * Turns data/content.json into the public index.html.
 * Every value is escaped here, so content typed in the admin panel can never
 * inject HTML or scripts into the site. Two small formatting rules apply to
 * "rich" fields: **text** becomes bold, and a new line becomes a line break.
 */

const ICONS = {
  github: '<svg viewBox="0 0 24 24"><path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/></svg>',
  instagram: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6"/></svg>',
  linkedin: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10.5V16M8 7.5v.01M11.5 16v-3.2c0-1.4 1-2.3 2.2-2.3s2 .8 2 2.3V16"/></svg>',
  email: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  whatsapp: '<svg viewBox="0 0 24 24"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.8Z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 1a4 4 0 0 1-2-2l1-1-1-2Z"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M4 4l16 16M20 4 4 20"/></svg>',
  facebook: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M15.5 8H14a2 2 0 0 0-2 2v11M9.5 13h5"/></svg>',
  youtube: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="m10 9.5 4.5 2.5-4.5 2.5Z"/></svg>',
  behance: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 8h3a2 2 0 0 1 0 4H7Zm0 4h3.5a2 2 0 0 1 0 4H7Zm7-3h3m-3.2 4.5h4.2a2 2 0 1 0-4.2 0 2 2 0 0 0 3.6 1.2"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  location: '<svg viewBox="0 0 24 24"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  // hero chips
  code: '<b>&lt;/&gt;</b>',
  phone: '<svg viewBox="0 0 24 24"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></svg>',
  desktop: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/></svg>',
};

const CHIP_CLASSES = ['chip--a', 'chip--b', 'chip--c'];

/* ---------------- helpers ---------------- */

const str = v => (v === undefined || v === null ? '' : String(v));
const text = v => str(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = v => text(v).replace(/"/g, '&quot;');
const rich = v => text(v).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\r?\n/g, '<br>');
const list = v => (Array.isArray(v) ? v : []);
const shown = obj => obj && obj.visible !== false;

/** Only allow safe link targets: web, mail, phone, in-page anchors and local paths. */
function url(v) {
  const u = str(v).trim().replace(/[\u0000-\u001f\u007f]/g, '');
  if (!u) return '#';
  if (/^(javascript|data|vbscript|file):/i.test(u.replace(/\s+/g, ''))) return '#';
  return attr(u);
}

const isExternal = v => /^https?:\/\//i.test(str(v).trim());
const ext = v => (isExternal(v) ? ' target="_blank" rel="noopener"' : '');
const sec = d => String(+d.toFixed(2)).replace(/^0\./, '.');
const delay = (i, step = 0.08, cycle = 4) => {
  const d = (i % cycle) * step;
  return d ? ` style="--d:${sec(d)}s"` : '';
};
const icon = name => ICONS[name] || ICONS.link;

function initials(title) {
  const words = str(title).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '·';
  if (words.length === 1) return words[0].slice(0, 2);
  return (words[0][0] + words[1][0]).toUpperCase();
}

/** Raw (not HTML-escaped) safe URL, for the JSON data the page script reads. */
function safeUrl(v) {
  const u = str(v).trim().replace(/[\u0000-\u001f\u007f]/g, '');
  if (!u || /^(javascript|data|vbscript|file):/i.test(u.replace(/\s+/g, ''))) return '';
  return u;
}

/** YouTube / Vimeo links become embeds, .mp4/.webm files play in a <video>, other links open in a new tab. */
function videoInfo(v) {
  const u = safeUrl(v);
  if (!u) return null;
  let m = u.match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{6,20})/i);
  if (m) return { kind: 'embed', src: `https://www.youtube-nocookie.com/embed/${m[1]}?rel=0` };
  m = u.match(/^https?:\/\/(?:www\.|player\.)?vimeo\.com\/(?:video\/)?(\d{5,12})/i);
  if (m) return { kind: 'embed', src: `https://player.vimeo.com/video/${m[1]}` };
  if (/\.(mp4|webm)(\?.*)?$/i.test(u)) return { kind: 'file', src: u };
  if (/^https?:\/\//i.test(u)) return { kind: 'link', src: u };
  return null;
}

/** Blank lines split the "details" text into paragraphs. */
const paras = v => str(v).split(/\n\s*\n/).map(s => s.trim()).filter(Boolean).map(s => `<p>${rich(s)}</p>`).join('');

/** All videos of a project: the "videos" list, plus an older single "video" field if present. */
function videoList(obj) {
  const rows = list(obj.videos).filter(r => r && str(r.video).trim()).map(r => ({ video: r.video, caption: r.caption }));
  if (str(obj.video).trim() && !rows.some(r => r.video === obj.video)) rows.unshift({ video: obj.video, caption: '' });
  return rows.map(r => { const v = videoInfo(r.video); return v && { ...v, caption: str(r.caption) }; }).filter(Boolean);
}

/** Main image first, then the gallery (without repeating the main image). */
function slides(main, mainCaption, gallery) {
  const out = [];
  const seen = new Set();
  const add = (src, caption) => { const s = safeUrl(src); if (s && !seen.has(s)) { seen.add(s); out.push({ src: s, caption: str(caption) }); } };
  add(main, mainCaption);
  list(gallery).forEach(g => g && add(g.image, g.caption));
  return out;
}

/** The project data the "See details" window is built from (embedded as JSON in the page). */
function projectDetails(p, num) {
  const out = [];
  const f = p.featured || {};
  if (shown(f)) {
    const imgs = slides(f.image1, f.image1Alt, [{ image: f.image2, caption: f.image2Alt }, { image: f.image3, caption: f.image3Alt }, ...list(f.gallery)]);
    out.push({
      id: 'featured', num: '01', title: str(f.name), sub: str(f.nameAr), tags: str(f.tags),
      html: `<p>${rich(f.description)}</p>${paras(f.details)}`,
      bullets: list(f.bullets).map(rich),
      images: imgs, videos: videoList(f),
      links: str(f.linkUrl).trim() ? [{ href: safeUrl(f.linkUrl), label: str(f.linkLabel || 'View project ↗'), live: true }] : [],
      note: '',
    });
  }
  list(p.items).filter(shown).forEach((it, i) => {
    const links = [];
    if (str(it.liveUrl).trim()) links.push({ href: safeUrl(it.liveUrl), label: 'Live demo ↗', live: true });
    if (str(it.codeUrl).trim()) links.push({ href: safeUrl(it.codeUrl), label: 'Code ↗' });
    out.push({
      id: str(it.id) || `p${i}`, num: String(num + i).padStart(2, '0'), title: str(it.title), sub: '', tags: str(it.tags),
      html: `<p>${rich(it.description)}</p>${paras(it.details)}`,
      bullets: [],
      images: slides(it.image, '', it.gallery), videos: videoList(it),
      links, note: links.length ? '' : str(it.privateNote),
    });
  });
  return out;
}

/** The "See details" window (carousel + video) and the full-screen image viewer. Filled by js/main.js. */
function detailsDialogs(p) {
  if (!shown(p)) return '';
  const data = projectDetails(p, shown(p.featured || {}) ? 2 : 1);
  if (!data.length) return '';
  const json = JSON.stringify(data).replace(/</g, String.fromCharCode(92) + 'u003c'); // so no '</script>' inside the data can end the block early
  return `
<dialog class="pd" id="projectDialog" aria-labelledby="pdTitle">
  <article class="pd__box">
    <button class="pd__close" type="button" aria-label="Close" data-close>×</button>
    <header class="pd__head">
      <span class="pd__num"></span>
      <h2 class="pd__title" id="pdTitle"></h2>
      <p class="pd__tags"></p>
    </header>
    <section class="carousel" aria-roledescription="carousel" aria-label="Screenshots">
      <div class="carousel__track" tabindex="0"></div>
      <button class="carousel__btn carousel__btn--prev" type="button" aria-label="Previous image">‹</button>
      <button class="carousel__btn carousel__btn--next" type="button" aria-label="Next image">›</button>
      <p class="carousel__count" aria-live="polite"></p>
    </section>
    <div class="carousel__thumbs" role="group" aria-label="Choose an image"></div>
    <div class="pd__grid">
      <div class="pd__text"></div>
      <div class="pd__video"></div>
    </div>
    <div class="pd__links"></div>
  </article>
</dialog>

<dialog class="lb" id="lightbox" aria-label="Image viewer">
  <figure class="lb__fig"><img alt=""><figcaption></figcaption></figure>
  <button class="lb__close" type="button" aria-label="Close" data-close>×</button>
  <button class="lb__btn lb__btn--prev" type="button" aria-label="Previous image">‹</button>
  <button class="lb__btn lb__btn--next" type="button" aria-label="Next image">›</button>
  <p class="lb__count"></p>
</dialog>

<script type="application/json" id="projectData">${json}</script>`;
}

/** A figure that shows a striped placeholder until the image exists. */
function photo(cls, src, alt, phLabel) {
  const s = str(src).trim();
  const label = attr(phLabel || s || 'image');
  if (!s) return `<figure class="${cls} ph" data-ph="${label}"></figure>`;
  return `<figure class="${cls} ph" data-ph="${label}">
        <img src="${url(s)}" alt="${attr(alt)}" onerror="this.remove()">
      </figure>`;
}

/* ---------------- sections ---------------- */

function navLinks(c) {
  // hide links that point to a hidden section
  const hidden = new Set(
    Object.entries({ '#about': c.about, '#build': c.build, '#work': c.projects, '#highlights': c.highlights, '#collab': c.collab, '#message': c.messages, '#contact': c.contact })
      .filter(([, sec]) => !shown(sec)).map(([id]) => id)
  );
  return list(c.site.nav).filter(l => str(l.label).trim() && !hidden.has(str(l.href).trim()));
}

function head(c) {
  const s = c.site;
  const site = str(s.url).trim();
  const abs = p => (!p ? '' : isExternal(p) ? p : site.replace(/\/?$/, '/') + str(p).replace(/^\.?\//, ''));
  const ogImage = abs(s.ogImage);
  return `<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${text(s.title)}</title>
  <meta name="description" content="${attr(s.description)}">
  <meta name="theme-color" content="${attr(s.themeColor || '#fdf5e4')}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${attr(s.title)}">
  <meta property="og:description" content="${attr(s.ogDescription || s.description)}">
${site ? `  <meta property="og:url" content="${url(site)}">\n` : ''}${ogImage ? `  <meta property="og:image" content="${url(ogImage)}">\n` : ''}  <meta name="twitter:card" content="summary_large_image">

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Merriweather:ital,wght@0,700;0,900;1,700&family=Poppins:wght@400;500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="css/style.css">
  <script>document.documentElement.classList.add('js')</script>
</head>`;
}

function nav(c) {
  const s = c.site;
  const links = navLinks(c).map(l => `      <a href="${url(l.href)}">${text(l.label)}</a>`).join('\n');
  const cta = str(s.ctaLabel).trim()
    ? `\n    <a href="${url(s.ctaHref)}" class="btn btn--maroon btn--sm nav__cta">${text(s.ctaLabel)}</a>` : '';
  return `<header class="nav" id="nav">
  <div class="nav__inner">
    <a href="#top" class="nav__logo" aria-label="${attr(s.logo)}, back to top">${text(s.logo)}<span>.</span></a>
    <nav class="nav__links" id="navLinks" aria-label="Main">
${links}
    </nav>${cta}
    <button class="nav__burger" id="burger" aria-label="Open menu" aria-expanded="false" aria-controls="navLinks">
      <span></span><span></span>
    </button>
  </div>
</header>`;
}

function hero(c) {
  const h = c.hero;
  const social = list(c.social).filter(x => x.inHero !== false && str(x.url).trim())
    .map(x => `        <li><a href="${url(x.url)}"${ext(x.url)} aria-label="${attr(x.name)}">${icon(x.icon)}</a></li>`).join('\n');
  const chips = list(h.chips).slice(0, 3)
    .map((ch, i) => `      <span class="chip ${CHIP_CLASSES[i]}">${icon(ch.icon)} ${text(ch.label)}</span>`).join('\n');
  const btns = [];
  if (str(h.primaryLabel).trim()) {
    btns.push(`        <a href="${url(h.primaryHref)}" class="btn btn--maroon">${text(h.primaryLabel)}
          <svg class="btn__cursor" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 3l14 7-6 2-2 6z"/></svg>
        </a>`);
  }
  if (str(h.secondaryLabel).trim()) btns.push(`        <a href="${url(h.secondaryHref)}" class="btn btn--outline">${text(h.secondaryLabel)}</a>`);

  return `<section class="hero" id="top">
  <div class="wrap hero__grid">
    <div class="hero__text reveal">
      <p class="kicker">${text(h.kicker)}</p>
      <h1>${rich(h.heading)}</h1>
      <p class="hero__lead">${rich(h.lead)}</p>
      <div class="hero__btns">
${btns.join('\n')}
      </div>${social ? `
      <ul class="hero__social" aria-label="Social links">
${social}
      </ul>` : ''}
    </div>

    <div class="hero__visual reveal" style="--d:.15s">
      ${photo('hero__portrait', h.image, h.imageAlt)}
${chips}
    </div>
  </div>
</section>`;
}

function about(c) {
  const a = c.about;
  if (!shown(a)) return '';
  const paras = list(a.paragraphs).map(p => `        <p>${rich(p)}</p>`).join('\n');
  const edu = list(a.education).map(e => `          <li><small>${text(e.status)}</small><strong>${text(e.title)}</strong></li>`).join('\n');
  const skills = list(a.skills).map(s => `          <li><strong>${text(s.title)}</strong><span>${text(s.detail)}</span></li>`).join('\n');
  const tools = list(a.tools).map(t => `<li>${text(t)}</li>`).join('');
  const cols = [];
  if (edu) cols.push(`      <div class="info__col">
        <h3>${text(a.educationTitle)}</h3>
        <ul class="timeline">
${edu}
        </ul>
      </div>`);
  if (skills) cols.push(`      <div class="info__col">
        <h3>${text(a.skillsTitle)}</h3>
        <ul class="timeline">
${skills}
        </ul>
      </div>`);
  if (tools) cols.push(`      <div class="info__col">
        <h3>${text(a.toolsTitle)}</h3>
        <ul class="tools">
          ${tools}
        </ul>
      </div>`);

  return `<section class="sec sec--light" id="about">
  <div class="wrap">
    <div class="about">
      <div class="frame reveal">
        ${photo('frame__inner', a.image, a.imageAlt).replace(/^<figure/, '<div').replace(/<\/figure>$/, '</div>')}
      </div>

      <div class="about__text reveal" style="--d:.1s">
        <p class="kicker">${text(a.kicker)}</p>
        <h2 class="h2">${rich(a.heading)}</h2>
${paras}${str(a.sign).trim() ? `\n        <p class="about__sign">${text(a.sign)}</p>` : ''}
      </div>
    </div>
${cols.length ? `
    <div class="info reveal">
${cols.join('\n')}
    </div>` : ''}
  </div>
</section>`;
}

function build(c) {
  const b = c.build;
  if (!shown(b)) return '';
  const cards = list(b.cards);
  const half = Math.ceil(cards.length / 2);
  const left = cards.slice(0, half), right = cards.slice(half);
  const card = (x, d) => `        <article class="folder reveal"${d ? ` style="--d:${sec(d)}s"` : ''}>
          <h3>${text(x.title)}</h3>
          <p>${text(x.text)}</p>
        </article>`;
  return `<section class="sec stripes" id="build">
  <div class="wrap">
    <h2 class="h2 h2--caps center reveal">${text(b.title)}</h2>

    <div class="build">
      <div class="build__col">
${left.map((x, i) => card(x, i * 0.1)).join('\n')}
      </div>

      ${photo('build__photo', b.image, b.imageAlt).replace('class="build__photo ph"', 'class="build__photo ph reveal"')}

      <div class="build__col">
${right.map((x, i) => card(x, 0.05 + i * 0.1)).join('\n')}
      </div>
    </div>
  </div>
</section>`;
}

function projects(c) {
  const p = c.projects;
  if (!shown(p)) return '';
  const f = p.featured || {};
  let num = 1;
  let featured = '';
  if (shown(f)) {
    num = 2;
    const bullets = list(f.bullets).map(b => `          <li>${rich(b)}</li>`).join('\n');
    const imgs = [1, 2, 3].map((n, i) => {
      const src = str(f[`image${n}`]).trim();
      const cls = `collage__${'abc'[i]}`;
      const ph = attr(src ? src.split('/').pop() : `image ${n}`);
      return src
        ? `        <figure class="${cls} ph" data-ph="${ph}"><img src="${url(src)}" alt="${attr(f[`image${n}Alt`])}" onerror="this.remove()"></figure>`
        : `        <figure class="${cls} ph" data-ph="${ph}"></figure>`;
    }).join('\n');
    featured = `
    <article class="feature reveal">
      <div class="feature__text">
        <h3 class="feature__title">${text(f.label)}</h3>
        <p class="feature__name">${text(f.name)}${str(f.nameAr).trim() ? ` <span lang="ar">${text(f.nameAr)}</span>` : ''}</p>
        <p>${rich(f.description)}</p>${bullets ? `
        <ul class="bullets">
${bullets}
        </ul>` : ''}
        <div class="feature__btns">${str(f.linkUrl).trim() ? `
          <a href="${url(f.linkUrl)}"${ext(f.linkUrl)} class="btn btn--maroon btn--square">${text(f.linkLabel || 'View project ↗')}</a>` : ''}
          <button type="button" class="btn ${str(f.linkUrl).trim() ? 'btn--outline' : 'btn--maroon'} btn--square" data-details="featured">${text(p.detailsLabel || 'See details')}</button>
        </div>
      </div>
      <div class="collage">
${imgs}${str(f.note).trim() ? `\n        <p class="collage__note">${text(f.note)}</p>` : ''}
      </div>
    </article>
`;
  }

  const filters = list(p.filters).filter(x => str(x.label).trim());
  const filterHtml = filters.length > 1 ? `
    <div class="filters reveal" role="group" aria-label="Filter projects">
${filters.map((x, i) => `      <button type="button" class="filter${i ? '' : ' is-active'}" data-filter="${attr(str(x.categories).trim() || 'all')}" aria-pressed="${i ? 'false' : 'true'}">${text(x.label)}</button>`).join('\n')}
    </div>
` : '';

  const items = list(p.items).filter(shown).map((it, i) => {
    const n = String(num + i).padStart(2, '0');
    const id = attr(str(it.id) || `p${i}`);
    const nImages = slides(it.image, '', it.gallery).length;
    const nVideos = videoList(it).length;
    const what = [nImages > 1 ? `${nImages} images` : '', nVideos ? `▶ ${nVideos > 1 ? `${nVideos} videos` : 'video'}` : ''].filter(Boolean);
    const badge = what.length ? `<span class="project__count">${what.join(' · ')}</span>` : '';
    const img = str(it.image).trim()
      ? `<button type="button" class="project__img ph" data-details="${id}" aria-label="See details: ${attr(it.title)}"><img src="${url(it.image)}" alt="${attr(it.title)}" onerror="this.remove()">${badge}</button>`
      : `<button type="button" class="project__img cover" data-details="${id}" aria-label="See details: ${attr(it.title)}"><span aria-hidden="true">${text(str(it.initials).trim() || initials(it.title))}</span>${badge}</button>`;
    const links = [`<button type="button" class="project__more" data-details="${id}">${text(p.detailsLabel || 'See details')}</button>`];
    if (str(it.liveUrl).trim()) links.push(`<a href="${url(it.liveUrl)}"${ext(it.liveUrl)} class="is-live">Live demo ↗</a>`);
    if (str(it.codeUrl).trim()) links.push(`<a href="${url(it.codeUrl)}"${ext(it.codeUrl)}>Code ↗</a>`);
    if (links.length === 1 && str(it.privateNote).trim()) links.push(`<span class="project__private">${text(it.privateNote)}</span>`);
    return `      <article class="project reveal" data-cat="${attr(str(it.categories).trim() || 'other')}"${delay(i + 2)}>
        ${img}
        <div class="project__body">
          <span class="project__num">${n}</span>
          <h3>${text(it.title)}</h3>
          <p>${rich(it.description)}</p>${str(it.tags).trim() ? `
          <p class="project__tags">${text(it.tags)}</p>` : ''}${links.length ? `
          <div class="project__links">${links.join('')}</div>` : ''}
        </div>
      </article>`;
  }).join('\n');

  return `<section class="sec sec--light" id="work">
  <div class="wrap">
    <div class="head center reveal">
      <p class="kicker">${text(p.kicker)}</p>
      <h2 class="h2">${text(p.title)}</h2>${str(p.intro).trim() ? `
      <p>${text(p.intro)}</p>` : ''}
    </div>
${featured}${filterHtml}
    <div class="projects" id="projectGrid">
${items}
    </div>
${str(p.moreUrl).trim() ? `
    <p class="work__more reveal"><a href="${url(p.moreUrl)}"${ext(p.moreUrl)} class="btn btn--outline">${text(p.moreLabel || 'See more ↗')}</a></p>` : ''}
  </div>
</section>`;
}

function highlights(c) {
  const h = c.highlights;
  if (!shown(h)) return '';
  const stats = list(h.stats).map((s, i) => {
    const v = Number(s.value);
    const val = Number.isFinite(v) ? `<b data-count="${v}">${v}</b>` : `<b>${text(s.value)}</b>`;
    return `      <article class="stat reveal"${delay(i)}>
        <p class="stat__label">${text(s.label)}</p>
        ${val}
        <span>${text(s.caption)}</span>
      </article>`;
  }).join('\n');
  const langs = list(h.languages).filter(l => str(l.name).trim());
  const color = v => (/^#[0-9a-f]{3,8}$/i.test(str(v).trim()) ? str(v).trim() : '#6a1b1b');
  const pct = v => Math.max(0, Math.min(100, Number(v) || 0));
  const langBox = langs.length ? `
      <article class="stat stat--wide langs reveal">
        <p class="stat__label">${text(h.languagesTitle)}</p>
        <div class="langs__bar">
          ${langs.map(l => `<span style="--w:${pct(l.percent)}%;--c:${color(l.color)}"></span>`).join('')}
        </div>
        <ul class="langs__legend">
${langs.map(l => `          <li><i style="--c:${color(l.color)}"></i>${text(l.name)} <b>${pct(l.percent)}%</b></li>`).join('\n')}
        </ul>${str(h.linkUrl).trim() ? `
        <a href="${url(h.linkUrl)}"${ext(h.linkUrl)} class="link">${text(h.linkLabel || h.linkUrl)}</a>` : ''}
      </article>` : '';

  return `<section class="sec stripes" id="highlights">
  <div class="wrap">
    <h2 class="h2 h2--caps center reveal">${text(h.title)}</h2>

    <div class="stats">
${stats}${langBox}
    </div>
  </div>
</section>`;
}

function collab(c) {
  const k = c.collab;
  if (!shown(k)) return '';
  const packs = list(k.packs).map((p, i) => `      <article class="pack${p.highlight ? ' pack--maroon' : ''} reveal"${delay(i)}>
        <h3 class="pack__title">${text(p.label)}</h3>
        <p class="pack__sub">${text(p.title)}</p>
        <p>${text(p.text)}</p>${list(p.bullets).length ? `
        <ul class="bullets">
${list(p.bullets).map(b => `          <li>${rich(b)}</li>`).join('\n')}
        </ul>` : ''}
      </article>`).join('\n');
  const steps = list(k.steps).map((s, i) => `      <li><b>${i + 1}</b>${text(s)}</li>`).join('\n');

  return `<section class="band stripes" id="collab">
  <div class="band__box reveal">
    <p class="kicker">${text(k.kicker)}</p>
    <h2 class="h2">${rich(k.title)}</h2>
    <p>${rich(k.text)}</p>
  </div>
</section>
${packs || steps ? `
<section class="sec sec--light sec--tight">
  <div class="wrap">${packs ? `
    <div class="collab">
${packs}
    </div>` : ''}${steps ? `

    <ol class="steps reveal">
${steps}
    </ol>` : ''}
  </div>
</section>` : ''}`;
}

function messages(c) {
  const m = c.messages;
  if (!shown(m) || !Object.keys(m).length) return '';
  const endpoint = str(m.endpoint).trim() || '/api/public/messages';
  const types = list(m.types).filter(t => str(t).trim());
  const typeField = types.length ? `
          <label class="msg__field"><span>${text(m.typeLabel || 'Type')}</span>
            <select name="type">
${types.map(t => `              <option>${text(t)}</option>`).join('\n')}
            </select>
          </label>` : '';
  return `<section class="sec sec--light sec--tight" id="message">
  <div class="wrap">
    <div class="msg reveal">
      <div class="msg__text">
        <p class="kicker">${text(m.kicker)}</p>
        <h2 class="h2">${rich(m.title)}</h2>
        <p>${rich(m.text)}</p>
      </div>
      <form class="msg__form" data-endpoint="${url(endpoint)}" data-ok="${attr(m.successText)}" data-err="${attr(m.errorText)}">
        <div class="msg__row">
          <label class="msg__field"><span>${text(m.nameLabel || 'Name')}</span>
            <input type="text" name="name" required maxlength="100" autocomplete="name">
          </label>
          <label class="msg__field"><span>${text(m.emailLabel || 'Email')}</span>
            <input type="email" name="email" required maxlength="200" autocomplete="email">
          </label>
        </div>${typeField}
        <label class="msg__field"><span>${text(m.messageLabel || 'Message')}</span>
          <textarea name="message" rows="5" required minlength="5" maxlength="5000" placeholder="${attr(m.messagePlaceholder)}"></textarea>
        </label>
        <label class="msg__hp" aria-hidden="true">Leave this empty <input type="text" name="website" tabindex="-1" autocomplete="off"></label>
        <div class="msg__send">
          <button type="submit" class="btn btn--maroon">${text(m.buttonLabel || 'Send')}</button>
          <p class="msg__status" role="status" aria-live="polite"></p>
        </div>
      </form>
    </div>
  </div>
</section>`;
}

function contact(c) {
  const k = c.contact;
  if (!shown(k)) return '';
  const btns = list(k.buttons).filter(b => str(b.label).trim())
    .map(b => `          <a href="${url(b.url)}"${ext(b.url)} class="btn ${b.style === 'ghost' ? 'btn--ghost' : 'btn--cream'}">${text(b.label)}</a>`).join('\n');
  const items = list(c.social).filter(x => x.inContact !== false && str(x.url).trim())
    .map(x => `        <li>${icon(x.icon)}<a href="${url(x.url)}"${ext(x.url)}>${text(x.handle || x.name)}</a></li>`);
  if (str(k.location).trim()) items.push(`        <li>${ICONS.location}<span>${text(k.location)}</span></li>`);

  return `<section class="sec sec--light sec--tight" id="contact">
  <div class="wrap">
    <div class="contact reveal">
      <div class="contact__text">
        <p class="kicker kicker--light">${text(k.kicker)}</p>
        <h2>${rich(k.title)}</h2>
        <p>${rich(k.text)}</p>${btns ? `
        <div class="contact__btns">
${btns}
        </div>` : ''}
      </div>${items.length ? `
      <ul class="contact__list">
${items.join('\n')}
      </ul>` : ''}
    </div>
  </div>
</section>`;
}

function footer(c) {
  const f = c.footer || {};
  const links = navLinks(c).map(l => `<a href="${url(l.href)}">${text(l.label)}</a>`).join('');
  const year = new Date().getFullYear();
  return `<footer class="footer">
  <div class="wrap footer__inner">
    <a href="#top" class="nav__logo nav__logo--light">${text(c.site.logo)}<span>.</span></a>
    <nav class="footer__nav" aria-label="Footer">
      ${links}
    </nav>
    <p class="footer__copy">© <span id="year">${year}</span> ${text(f.name)}${str(f.tagline).trim() ? ` · ${text(f.tagline)}` : ''}</p>
  </div>
</footer>`;
}

/* ---------------- page ---------------- */

function render(content, { preview = false } = {}) {
  const c = normalize(content);
  const sections = [hero(c), about(c), build(c), projects(c), highlights(c), collab(c), messages(c), contact(c)]
    .filter(Boolean).join('\n\n');
  let html = `<!doctype html>
<!-- This file is generated by the admin panel from data/content.json.
     Edit the content at /admin (npm start) instead of editing this file. -->
<html lang="${attr(c.site.lang || 'en')}">
${head(c)}
<body>

${nav(c)}

<main>

${sections}

</main>

${footer(c)}
${detailsDialogs(c.projects)}

<script src="js/main.js"></script>
</body>
</html>
`;
  if (preview) html = html.replace('<head>', '<head>\n  <base href="/">');
  return html;
}

/** Fill in missing groups so the renderer never crashes on partial content. */
function normalize(content) {
  const c = content && typeof content === 'object' ? content : {};
  const groups = ['site', 'hero', 'about', 'build', 'projects', 'highlights', 'collab', 'messages', 'contact', 'footer'];
  const out = { ...c, social: list(c.social) };
  for (const g of groups) out[g] = c[g] && typeof c[g] === 'object' ? c[g] : {};
  return out;
}

module.exports = { render, ICONS };
