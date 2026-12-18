'use strict';
/*
 * Reads and writes the portfolio content, rebuilds index.html, keeps backups
 * and manages files in /images.
 */
const fs = require('fs');
const path = require('path');
const { render } = require('./render');

const MAX_BACKUPS = 30;
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg', '.avif']);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const VIDEO_EXT = new Set(['.mp4', '.webm']);
const MAX_VIDEO_BYTES = 40 * 1024 * 1024; // GitHub refuses files over 100 MB; keep videos short

function create(root) {
  const contentFile = path.join(root, 'data', 'content.json');
  const indexFile = path.join(root, 'index.html');
  const imagesDir = path.join(root, 'images');
  const videosDir = path.join(root, 'videos');
  const backupsDir = path.join(root, '.admin', 'backups');

  const writeAtomic = (file, data) => {
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, file);
  };

  const load = () => JSON.parse(fs.readFileSync(contentFile, 'utf8'));

  function backup() {
    if (!fs.existsSync(contentFile)) return;
    fs.mkdirSync(backupsDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(contentFile, path.join(backupsDir, `${stamp}.json`));
    const all = fs.readdirSync(backupsDir).filter(f => f.endsWith('.json')).sort();
    all.slice(0, Math.max(0, all.length - MAX_BACKUPS)).forEach(f => fs.unlinkSync(path.join(backupsDir, f)));
  }

  function validate(content) {
    if (!content || typeof content !== 'object' || Array.isArray(content)) throw new Error('Content must be an object.');
    for (const key of ['site', 'hero']) {
      if (!content[key] || typeof content[key] !== 'object') throw new Error(`Missing "${key}" section.`);
    }
    const json = JSON.stringify(content, null, 2);
    if (json.length > 2 * 1024 * 1024) throw new Error('Content is too large.');
    render(content); // throws if something is badly broken
    return json;
  }

  function buildSite(content = load()) {
    writeAtomic(indexFile, render(content));
  }

  function save(content) {
    const json = validate(content);
    backup();
    writeAtomic(contentFile, json + '\n');
    buildSite(content);
  }

  function listBackups() {
    if (!fs.existsSync(backupsDir)) return [];
    return fs.readdirSync(backupsDir).filter(f => f.endsWith('.json')).sort().reverse().map(f => {
      const id = f.replace(/\.json$/, '');
      // ids look like 2026-12-01T17-39-16-931Z -> 2026-12-01T17:39:16.931Z
      const date = id.replace(/T(\d\d)-(\d\d)-(\d\d)-(\d+)Z$/, 'T$1:$2:$3.$4Z');
      return { id, date, size: fs.statSync(path.join(backupsDir, f)).size };
    });
  }

  function restoreBackup(id) {
    if (!/^[\w-]+$/.test(id)) throw new Error('Bad backup id.');
    const file = path.join(backupsDir, `${id}.json`);
    if (!fs.existsSync(file)) throw new Error('Backup not found.');
    save(JSON.parse(fs.readFileSync(file, 'utf8')));
  }

  /* ---------------- images ---------------- */

  function listImages() {
    if (!fs.existsSync(imagesDir)) return [];
    return fs.readdirSync(imagesDir)
      .filter(f => IMAGE_EXT.has(path.extname(f).toLowerCase()))
      .map(f => {
        const st = fs.statSync(path.join(imagesDir, f));
        return { name: f, path: `images/${f}`, size: st.size, date: st.mtime.toISOString() };
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  function cleanName(name) {
    const ext = path.extname(name).toLowerCase();
    const base = path.basename(name, path.extname(name)).toLowerCase()
      .normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'image';
    return { base, ext: ext === '.jpeg' ? '.jpg' : ext };
  }

  function saveImage(name, dataUrl, { overwrite = false } = {}) {
    const m = /^data:([\w/+.-]+);base64,(.+)$/s.exec(String(dataUrl || ''));
    if (!m) throw new Error('The upload is not a valid file.');
    const { base, ext } = cleanName(String(name || 'image.png'));
    if (!IMAGE_EXT.has(ext)) throw new Error('Only JPG, PNG, WebP, GIF, AVIF or SVG images are allowed.');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > MAX_IMAGE_BYTES) throw new Error('Image is larger than 8 MB.');
    if (ext === '.svg' && /<script|on\w+\s*=|javascript:/i.test(buf.toString('utf8'))) {
      throw new Error('This SVG contains scripts and was refused.');
    }
    fs.mkdirSync(imagesDir, { recursive: true });
    let file = `${base}${ext}`;
    for (let i = 2; !overwrite && fs.existsSync(path.join(imagesDir, file)); i++) file = `${base}-${i}${ext}`;
    fs.writeFileSync(path.join(imagesDir, file), buf);
    return { name: file, path: `images/${file}` };
  }

  /** Project videos go to /videos (MP4 or WebM, up to 40 MB). */
  function saveVideo(name, dataUrl) {
    const m = /^data:([\w/+.-]+);base64,(.+)$/s.exec(String(dataUrl || ''));
    if (!m) throw new Error('The upload is not a valid file.');
    const { base, ext } = cleanName(String(name || 'video.mp4'));
    if (!VIDEO_EXT.has(ext)) throw new Error('Only MP4 or WebM videos are allowed.');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > MAX_VIDEO_BYTES) throw new Error('Video is larger than 40 MB. Upload it to YouTube and paste the link instead.');
    fs.mkdirSync(videosDir, { recursive: true });
    let file = `${base}${ext}`;
    for (let i = 2; fs.existsSync(path.join(videosDir, file)); i++) file = `${base}-${i}${ext}`;
    fs.writeFileSync(path.join(videosDir, file), buf);
    return { name: file, path: `videos/${file}` };
  }

  function deleteImage(name) {
    const file = path.basename(String(name));
    if (file !== name || !IMAGE_EXT.has(path.extname(file).toLowerCase())) throw new Error('Bad file name.');
    const full = path.join(imagesDir, file);
    if (!fs.existsSync(full)) throw new Error('Image not found.');
    fs.unlinkSync(full);
  }

  /** Which content fields use this image (so the UI can warn before deleting). */
  function imageUsage(name, content = load()) {
    const target = `images/${name}`;
    const hits = [];
    (function walk(v, p) {
      if (typeof v === 'string') { if (v.trim() === target) hits.push(p); }
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, p ? `${p}.${k}` : k);
    })(content, '');
    return hits;
  }

  return {
    load, save, buildSite, listBackups, restoreBackup,
    listImages, saveImage, saveVideo, deleteImage, imageUsage, preview: c => render(c, { preview: true }),
  };
}

module.exports = { create };
