'use strict';
/*
 * "Publish" = commit the site files and push them to GitHub, so GitHub Pages
 * (or any host that deploys from the repo) shows the new version.
 *
 * Auto publish: every change saved in the admin calls schedule(). Changes made
 * within a few seconds become one commit, and publishes run one at a time.
 */
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

// Only these paths are ever committed from the admin panel.
const SITE_PATHS = ['index.html', 'data', 'images', 'videos', 'css', 'js'];

function create(root) {
  const git = (...args) => new Promise(resolve => {
    execFile('git', args, { cwd: root, timeout: 120e3, windowsHide: true }, (err, stdout, stderr) => {
      resolve({ ok: !err, out: String(stdout).trimEnd(), err: String(stderr || (err && err.message) || '').trim() });
    });
  });

  async function status() {
    const repo = await git('rev-parse', '--is-inside-work-tree');
    if (!repo.ok) return { repo: false };
    const [branch, remote, changes, ahead] = await Promise.all([
      git('rev-parse', '--abbrev-ref', 'HEAD'),
      git('remote'),
      git('status', '--porcelain', '--', ...SITE_PATHS),
      git('rev-list', '--count', '@{u}..HEAD'),
    ]);
    const remotes = remote.out.trim() ? remote.out.trim().split(/\s+/) : [];
    return {
      repo: true,
      branch: branch.out.trim(),
      remote: remotes.includes('origin') ? 'origin' : remotes[0] || null,
      changes: changes.out ? changes.out.split('\n').map(l => ({ code: l.slice(0, 2).trim(), file: l.slice(3) })) : [],
      unpushed: ahead.ok ? Number(ahead.out.trim()) || 0 : null,
    };
  }

  async function publish(message) {
    const st = await status();
    if (!st.repo) throw new Error('This folder is not a git repository.');
    const log = [];
    const msg = String(message || '').trim().slice(0, 200) || 'Update portfolio content';

    if (st.changes.length) {
      // git add fails on a path that is neither on disk nor tracked (e.g. no videos/ folder yet)
      const tracked = (await git('ls-files', '--', ...SITE_PATHS)).out.split('\n').map(f => f.split('/')[0]);
      const paths = SITE_PATHS.filter(p => fs.existsSync(path.join(root, p)) || tracked.includes(p));
      const add = await git('add', '--', ...paths);
      if (!add.ok) throw new Error(add.err);
      const commit = await git('commit', '-m', msg);
      if (!commit.ok) throw new Error(commit.err || commit.out);
      log.push(commit.out.split('\n')[0]);
    } else {
      log.push('No new changes to commit.');
    }

    if (!st.remote) {
      log.push('Committed locally. No GitHub remote is set up yet, so nothing was pushed.');
      return { pushed: false, log };
    }
    const push = await git('push', '-u', st.remote, st.branch);
    if (!push.ok) throw new Error(`Commit saved, but push failed:\n${push.err}`);
    log.push(push.err || push.out || `Pushed to ${st.remote}/${st.branch}.`);
    return { pushed: true, log };
  }

  /* ---------- one publish at a time + auto publish after saves ---------- */

  const AUTO_DELAY = 3000; // wait this long after the last change, so quick edits make one commit
  const sync = { auto: process.env.AUTO_PUBLISH !== '0', state: 'idle', at: null, error: '', log: [] };
  const reasons = new Set();
  let chain = Promise.resolve();
  let timer = null;
  let running = 0;

  function finish(err, r) {
    running--;
    if (running || timer) return; // more work is waiting: keep showing it
    Object.assign(sync, err
      ? { state: 'error', at: new Date().toISOString(), error: err.message || String(err), log: [] }
      : { state: r.pushed ? 'live' : 'local', at: new Date().toISOString(), error: '', log: r.log });
  }

  /** Publish now, after any publish already running. Used by the Publish button and auto publish. */
  function publishQueued(message) {
    running++;
    const job = chain.then(() => { sync.state = 'publishing'; return publish(message); });
    chain = job.catch(() => {});
    job.then(r => finish(null, r), e => finish(e));
    return job;
  }

  /** A change was saved: publish it a few seconds after the last one. */
  function schedule(reason) {
    if (!sync.auto) return;
    if (reason) reasons.add(reason);
    clearTimeout(timer);
    sync.state = 'pending';
    timer = setTimeout(() => {
      timer = null;
      const what = [...reasons].join(', ');
      reasons.clear();
      publishQueued(`Update portfolio from admin${what ? `: ${what}` : ''}`).catch(() => { /* shown in syncStatus */ });
    }, AUTO_DELAY);
  }

  async function syncStatus() {
    const st = await status();
    return { ...sync, remote: st.remote || null, changes: st.repo ? st.changes.length : 0, unpushed: st.unpushed || 0 };
  }

  return { status, publish: publishQueued, schedule, syncStatus };
}

module.exports = { create };
