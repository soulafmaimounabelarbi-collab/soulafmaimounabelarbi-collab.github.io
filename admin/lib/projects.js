'use strict';
/*
 * Projects API logic: add, edit, delete and reorder the project cards.
 * Each change is validated, saved to data/content.json (with a backup) and
 * rebuilds index.html right away through the store.
 */
const crypto = require('crypto');

const LIMITS = { title: 120, description: 1200, details: 4000, tags: 200, categories: 120, initials: 3, image: 300, codeUrl: 500, liveUrl: 500, privateNote: 120, caption: 200, video: 500, gallery: 24 };

function create(store) {
  const newId = () => crypto.randomBytes(5).toString('hex');

  /** Load content and make sure every project has a stable id. */
  function load() {
    const content = store.load();
    if (!content.projects || typeof content.projects !== 'object') content.projects = {};
    if (!Array.isArray(content.projects.items)) content.projects.items = [];
    let changed = false;
    const seen = new Set();
    for (const it of content.projects.items) {
      if (!it.id || seen.has(it.id)) { it.id = newId(); changed = true; }
      seen.add(it.id);
    }
    return { content, items: content.projects.items, changed };
  }

  const str = (v, max) => String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

  function checkUrl(v, label) {
    const u = str(v, LIMITS.codeUrl);
    if (u && !/^https?:\/\/[^\s]+$/i.test(u)) throw new Error(`${label} must start with http:// or https://`);
    return u;
  }

  function checkImage(v) {
    const p = str(v, LIMITS.image);
    if (!p) return '';
    if (/^https?:\/\//i.test(p)) return p;
    if (!/^images\/[\w.\- ()]+\.(jpe?g|png|webp|gif|svg|avif)$/i.test(p)) throw new Error('Image must be a file from the images folder or a web address.');
    return p;
  }

  /** Video: a web address (YouTube, Vimeo, an .mp4 link) or a file from the videos folder. */
  function checkVideo(v) {
    const p = str(v, LIMITS.video);
    if (!p) return '';
    if (/^https?:\/\/[^\s]+$/i.test(p)) return p;
    if (!/^videos\/[\w.\- ()]+\.(mp4|webm)$/i.test(p)) throw new Error('Video must be a YouTube or Vimeo link, or an MP4/WebM file from the videos folder.');
    return p;
  }

  /** Videos: up to 6 { video, caption }. An older single "video" field becomes the first one. */
  function checkVideos(list, legacy) {
    const rows = (Array.isArray(list) ? list : [])
      .map(r => (r && typeof r === 'object' ? { video: checkVideo(r.video), caption: str(r.caption, LIMITS.caption) } : null))
      .filter(r => r && r.video);
    const old = checkVideo(legacy);
    if (old && !rows.some(r => r.video === old)) rows.unshift({ video: old, caption: '' });
    if (rows.length > 6) throw new Error('A project can have up to 6 videos.');
    return rows;
  }

  /** Gallery: up to 24 { image, caption } items; rows without an image are dropped. */
  function checkGallery(v) {
    const rows = Array.isArray(v) ? v : [];
    const out = rows
      .map(r => (r && typeof r === 'object' ? { image: checkImage(r.image), caption: str(r.caption, LIMITS.caption) } : null))
      .filter(r => r && r.image);
    if (out.length > LIMITS.gallery) throw new Error(`A gallery can hold up to ${LIMITS.gallery} images.`);
    return out;
  }

  // like str() but keeps line breaks (for the longer "details" text)
  const multiline = (v, max) => String(v === undefined || v === null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);

  /** Clean and validate a project coming from the admin form. */
  function clean(data, base = {}) {
    const d = { ...base, ...(data && typeof data === 'object' ? data : {}) };
    const out = {
      id: base.id,
      visible: d.visible !== false,
      title: str(d.title, LIMITS.title),
      description: str(d.description, LIMITS.description).replace(/ {2,}/g, ' '),
      tags: str(d.tags, LIMITS.tags),
      categories: str(d.categories, LIMITS.categories).toLowerCase().split(/[\s,]+/).filter(Boolean).join(' '),
      initials: str(d.initials, LIMITS.initials),
      image: checkImage(d.image),
      codeUrl: checkUrl(d.codeUrl, 'Code link'),
      liveUrl: checkUrl(d.liveUrl, 'Live demo link'),
      privateNote: str(d.privateNote, LIMITS.privateNote),
      details: multiline(d.details, LIMITS.details),
      gallery: checkGallery(d.gallery),
      videos: checkVideos(d.videos, d.video),
    };
    if (!out.title) throw new Error('Please give the project a title.');
    if (!out.categories) out.categories = 'web';
    return out;
  }

  const result = items => ({ ok: true, items });

  function list() {
    const { content, items, changed } = load();
    if (changed) store.save(content); // stores the new ids once
    return items;
  }

  function add(data, position) {
    const { content, items } = load();
    if (items.length >= 200) throw new Error('You already have 200 projects.');
    const project = clean(data, { id: newId() });
    if (items.some(x => x.title.toLowerCase() === project.title.toLowerCase() && !(data && data.allowDuplicate))) {
      throw new Error(`A project called "${project.title}" already exists.`);
    }
    const at = Number.isInteger(position) && position >= 0 && position <= items.length ? position : items.length;
    items.splice(at, 0, project);
    store.save(content);
    return { ...result(items), project };
  }

  function update(id, data) {
    const { content, items } = load();
    const i = items.findIndex(x => x.id === id);
    if (i < 0) throw new Error('Project not found. It may have been deleted.');
    const project = clean(data, items[i]);
    if (items.some((x, j) => j !== i && x.title.toLowerCase() === project.title.toLowerCase())) {
      throw new Error(`Another project is already called "${project.title}".`);
    }
    items[i] = project;
    store.save(content);
    return { ...result(items), project };
  }

  function remove(id) {
    const { content, items } = load();
    const i = items.findIndex(x => x.id === id);
    if (i < 0) throw new Error('Project not found. It may have been deleted already.');
    const [project] = items.splice(i, 1);
    store.save(content);
    return { ...result(items), project, position: i };
  }

  function reorder(ids) {
    const { content, items } = load();
    if (!Array.isArray(ids) || ids.length !== items.length || new Set(ids).size !== ids.length) {
      throw new Error('The project list changed. Reload the page and try again.');
    }
    const byId = new Map(items.map(x => [x.id, x]));
    if (!ids.every(id => byId.has(id))) throw new Error('The project list changed. Reload the page and try again.');
    content.projects.items = ids.map(id => byId.get(id));
    store.save(content);
    return result(content.projects.items);
  }

  return { list, add, update, remove, reorder };
}

module.exports = { create };
