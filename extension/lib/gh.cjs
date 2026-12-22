// gh 호출 한 곳 — 테스트는 VIBE_GH_JS 로 가짜 gh(node 스크립트)를 끼운다 (네트워크 없이).
// origin 이 GitHub 이 아니면 lib/gitea.cjs 가 받는다. 거기서 Gitea 가 아니라고 확인되면 다시 gh 로 넘긴다.
const path = require('path');
const { spawnSync } = require('child_process');

/** origin 주소, 없으면 '' */
function originUrl(cwd) {
  const r = spawnSync('git', ['remote', 'get-url', 'origin'], { cwd, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : '';
}

/** 원격 주소 → { http, base, host, repo, user, pass } (못 읽으면 null). base 에는 로그인 정보를 넣지 않는다. */
function parseRemote(url) {
  let http = true;
  let u;
  try {
    const scp = /^(?:[^@/\s]+@)?([^:/\s]{2,}):(?!\/\/)(.+)$/.exec(url);
    u = new URL(scp ? `ssh://${scp[1]}/${scp[2]}` : url);
  } catch {
    return null;
  }
  if (!u.hostname) return null;
  if (u.protocol === 'ssh:') http = false;
  else if (!/^https?:$/.test(u.protocol)) return null;
  const parts = u.pathname.replace(/\/+$/, '').replace(/\.git$/, '').split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const prefix = parts.slice(0, -2).map((p) => `/${p}`).join('');
  return {
    http,
    base: http ? `${u.protocol}//${u.host}${prefix}` : `https://${u.hostname}${prefix}`,
    host: u.hostname,
    repo: parts.slice(-2).join('/'),
    user: decodeURIComponent(u.username),
    pass: decodeURIComponent(u.password),
  };
}

/** origin 이 GitHub 이 아닌 서버인가 (Gitea 인지는 lib/gitea.cjs 가 서버에 물어 정한다) */
function mayBeGitea(cwd) {
  const r = parseRemote(originUrl(cwd));
  return Boolean(r && !/(^|\.)github\.com$/i.test(r.host));
}

function ghSpawn(args, opts = {}) {
  const fake = process.env.VIBE_GH_JS;
  if (fake) return spawnSync(process.execPath, [fake, ...args], { encoding: 'utf8', ...opts });
  if (mayBeGitea(opts.cwd)) return spawnSync(process.execPath, [path.join(__dirname, 'gitea.cjs'), ...args], { encoding: 'utf8', ...opts });
  return spawnSync('gh', args, { encoding: 'utf8', ...opts });
}

module.exports = { ghSpawn, mayBeGitea, originUrl, parseRemote };
