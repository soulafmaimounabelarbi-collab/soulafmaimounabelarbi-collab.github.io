'use strict';
/*
 * "Publish" = commit the site files and push them to GitHub, so GitHub Pages
 * (or any host that deploys from the repo) shows the new version.
 */
const { execFile } = require('child_process');

// Only these paths are ever committed from the admin panel.
const SITE_PATHS = ['index.html', 'data', 'images', 'css', 'js'];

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
      const add = await git('add', '--', ...SITE_PATHS);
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

  return { status, publish };
}

module.exports = { create };
