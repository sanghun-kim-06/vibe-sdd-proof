#!/usr/bin/env node
// vibe 가 쓰는 gh 명령만 Gitea API 로 옮긴 것. lib/gh.cjs 가 부른다 — 인자와 출력 모양은 gh 와 같다.
//
//   auth status · repo view · pr create · pr view · pr comment · pr checks · pr edit --add-label · pr merge
//   vibe-raw-base  캡처 이미지 주소의 앞부분 (gh 에는 없는 명령)
//   pr merge --match-head-commit <SHA> 는 지금 head 가 그 값일 때만 합친다 (tools/gh.cjs 가 붙인다)
//
// 로그인은 git 에 저장된 것을 쓴다 (git credential fill). 토큰이나 비밀번호를 출력하지 않는다.
// 모르는 명령 · 옵션은 조용히 넘기지 않고 오류로 끝낸다.
// 종료: 0 성공 · 1 실패 · 8 끝나지 않은 검사 있음 (gh pr checks 와 같음)
const fs = require('fs');
const { spawnSync } = require('child_process');
const { originUrl, parseRemote } = require('./gh.cjs');

const TIMEOUT = 20000;
const PAGE = 50;
const VALUE = new Set(['--json', '--jq', '--repo', '--base', '--head', '--title', '--body-file', '--add-label', '--match-head-commit']);
const FLAG = new Set(['--merge', '--squash', '--rebase', '--delete-branch']);
const ALLOWED = {
  'auth status': [],
  'repo view': ['--json', '--jq'],
  'pr create': ['--base', '--head', '--title', '--body-file', '--repo'],
  'pr view': ['--json', '--repo'],
  'pr comment': ['--body-file', '--repo'],
  'pr checks': ['--json', '--repo'],
  'pr edit': ['--add-label', '--repo'],
  'pr merge': ['--merge', '--squash', '--rebase', '--delete-branch', '--repo', '--match-head-commit'],
  'vibe-raw-base': [],
};

class Fail extends Error {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parse(argv) {
  const name = argv[0] === 'vibe-raw-base' ? argv[0] : argv.slice(0, 2).join(' ');
  const allowed = ALLOWED[name];
  if (!allowed) throw new Fail(`Gitea 에서는 «${name}» 를 지원하지 않는다`);
  const o = { name, rest: [] };
  for (let i = name.split(' ').length; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith('--')) { o.rest.push(a); continue; }
    if (!allowed.includes(a)) throw new Fail(`Gitea 에서는 «${name} ${a}» 를 지원하지 않는다`);
    if (FLAG.has(a)) { o[a] = true; continue; }
    if (VALUE.has(a) && argv[i + 1] === undefined) throw new Fail(`${a} 값이 없다`);
    i += 1;
    o[a] = argv[i];
  }
  return o;
}

function credential(remote) {
  if (remote.user && remote.pass) return { user: remote.user, pass: remote.pass };
  const u = new URL(remote.base);
  const input = [`protocol=${u.protocol.slice(0, -1)}`, `host=${u.host}`, `path=${remote.repo}.git`, ...(remote.user ? [`username=${remote.user}`] : []), '', ''].join('\n');
  const r = spawnSync('git', ['credential', 'fill'], {
    input, encoding: 'utf8', timeout: TIMEOUT,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_ASKPASS: '', SSH_ASKPASS: '' },
  });
  const get = (k) => (new RegExp(`^${k}=(.*)$`, 'm').exec(r.stdout || '') || [])[1];
  const pass = get('password');
  if (r.status !== 0 || !pass) throw new Fail(`${u.host} 로그인이 git 에 저장돼 있지 않다 — 터미널에서 git push 를 한 번 해서 로그인한다`);
  return { user: get('username') || '', pass };
}

/** 'gitea' · 'other'(다른 서버) · 'down'(답이 없음) */
async function probe(remote) {
  try {
    const r = await fetch(`${remote.base}/api/v1/version`, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT) });
    const j = await r.json().catch(() => null);
    // 로그인해야만 볼 수 있게 설정된 Gitea 는 버전도 알려 주지 않고 이 문구로 거절한다
    if (r.status === 403 && j && /only signed in user is allowed to call apis/i.test(j.message || '')) return 'gitea';
    if (!r.ok) return 'other';
    return j && typeof j.version === 'string' ? 'gitea' : 'other';
  } catch {
    return 'down';
  }
}

function client(remote) {
  const cred = credential(remote);
  const auth = `Basic ${Buffer.from(`${cred.user}:${cred.pass}`).toString('base64')}`;
  return async (method, url, body) => {
    let r;
    try {
      r = await fetch(`${remote.base}/api/v1${url}`, {
        method, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT),
        headers: { authorization: auth, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      throw new Fail(`Gitea 에 닿지 못했다 (${remote.base}): ${e.name === 'TimeoutError' ? '시간 초과' : (e.cause && e.cause.code) || e.message}`);
    }
    const text = await r.text();
    if (r.ok) return text ? JSON.parse(text) : null;
    let message = '';
    try { message = JSON.parse(text).message || ''; } catch { /* 본문이 JSON 이 아니다 */ }
    const hint = r.status === 401 ? ' — git 에 저장된 로그인이 거절됐다. 2단계 인증을 쓰면 비밀번호 대신 액세스 토큰으로 로그인한다'
      : r.status >= 300 && r.status < 400 ? ' — 저장소 주소가 바뀌었다. git remote 를 새 주소로 고친다' : '';
    const err = new Fail(`Gitea ${method} ${url} 실패 (${r.status}): ${message.split('\n')[0]}${hint}`);
    err.status = r.status;
    throw err;
  };
}

async function pages(api, url) {
  const all = [];
  for (let page = 1; ; page += 1) {
    const list = await api('GET', `${url}${url.includes('?') ? '&' : '?'}limit=${PAGE}&page=${page}`);
    if (!list || !list.length) return all;
    all.push(...list);
  }
}

// 같은 저장소의 그 브랜치에서 올린 열린 PR (포크의 같은 이름은 뺀다)
async function openOnBranch(api, repo, branch) {
  return (await pages(api, `/repos/${repo}/pulls?state=open`))
    .filter((p) => p.head.ref === branch && p.head.repo && p.head.repo.full_name.toLowerCase() === repo.toLowerCase());
}

async function findPr(api, repo, ref) {
  if (/^\d+$/.test(ref || '')) return api('GET', `/repos/${repo}/pulls/${ref}`);
  const branch = ref || spawnSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).stdout.trim();
  if (!branch) throw new Fail('지금 브랜치를 알 수 없다 — PR 번호를 준다');
  const hit = await openOnBranch(api, repo, branch);
  if (!hit.length) throw new Fail(`no pull requests found for branch "${branch}"`);
  if (hit.length > 1) throw new Fail(`브랜치 ${branch} 의 열린 PR 이 여러 개다: ${hit.map((p) => `#${p.number}`).join(', ')} — 번호를 준다`);
  return hit[0];
}

// Gitea 는 PR 을 만든 직후 충돌 검사가 끝날 때까지 mergeable=false 를 준다
async function settled(api, repo, pr) {
  let p = pr;
  for (let i = 0; i < 10 && p.state === 'open' && !p.mergeable; i += 1) {
    await sleep(1000);
    p = await api('GET', `/repos/${repo}/pulls/${pr.number}`);
  }
  return p;
}

const BUCKET = { success: 'pass', warning: 'pass', pending: 'pending', skipped: 'skipping' };

async function statuses(api, repo, sha) {
  const all = [];
  for (let page = 1; ; page += 1) {
    const r = await api('GET', `/repos/${repo}/commits/${sha}/status?limit=${PAGE}&page=${page}`);
    const list = (r && r.statuses) || [];
    all.push(...list);
    if (!list.length || all.length >= (r.total_count || 0)) return all;
  }
}

async function run(o, remote) {
  const repo = o['--repo'] || remote.repo;
  const urlOf = (n) => `${remote.base}/${repo}/pulls/${n}`;
  const out = (x) => console.log(typeof x === 'string' ? x : JSON.stringify(x));
  if (o.name === 'vibe-raw-base') return out(`${remote.base}/${repo}/raw/branch`);
  if (o.name === 'repo view') return out(o['--jq'] ? repo : { nameWithOwner: repo });

  const api = client(remote);
  if (o.name === 'auth status') {
    const [me, r] = [await api('GET', '/user'), await api('GET', `/repos/${repo}`)];
    if (!r.permissions || !r.permissions.push) throw new Fail(`${me.login} 계정에 ${repo} 쓰기 권한이 없다`);
    if (r.has_pull_requests === false) throw new Fail(`${repo} 는 PR 기능이 꺼져 있다${r.mirror ? ' (다른 저장소를 따라가는 사본이다)' : ''}`);
    return out(`Gitea ${remote.base} 로그인됨: ${me.login}, ${repo} 쓰기 가능`);
  }
  if (o.name === 'pr create') {
    for (const k of ['--base', '--head', '--title', '--body-file']) if (!o[k]) throw new Fail(`${k} 가 필요하다`);
    const base = o['--base'].replace(/^origin\//, '');
    let pr;
    try {
      pr = await api('POST', `/repos/${repo}/pulls`, { base, head: o['--head'], title: o['--title'], body: fs.readFileSync(o['--body-file'], 'utf8') });
    } catch (e) {
      // 응답이 끊긴 뒤 다시 부른 것: 이미 만들어진 PR 의 주소를 준다
      if (e.status !== 409) throw e;
      const hit = (await openOnBranch(api, repo, o['--head'])).filter((p) => p.base.ref === base);
      if (hit.length !== 1) throw e;
      [pr] = hit;
      console.error('이미 있는 PR 이다. 제목과 본문은 바꾸지 않았다');
    }
    return out(urlOf(pr.number));
  }

  let pr = await findPr(api, repo, o.rest[0]);
  if (o.name === 'pr view') {
    const want = (o['--json'] || 'url').split(',');
    const res = {};
    if (want.includes('mergeable')) pr = await settled(api, repo, pr);
    for (const k of want) {
      if (k === 'url') res.url = urlOf(pr.number);
      else if (k === 'number' || k === 'title' || k === 'body') res[k] = pr[k];
      else if (k === 'state') res.state = pr.merged ? 'MERGED' : pr.state.toUpperCase();
      else if (k === 'headRefOid') res.headRefOid = pr.head.sha;
      else if (k === 'mergeable') res.mergeable = pr.state !== 'open' ? 'UNKNOWN' : pr.mergeable ? 'MERGEABLE' : 'CONFLICTING';
      else if (k === 'comments') res.comments = (await api('GET', `/repos/${repo}/issues/${pr.number}/comments`)).map((c) => ({ body: c.body }));
      else throw new Fail(`Gitea 에서는 pr view 의 «${k}» 를 지원하지 않는다`);
    }
    return out(res);
  }
  if (o.name === 'pr comment') {
    if (!o['--body-file']) throw new Fail('--body-file 이 필요하다');
    const c = await api('POST', `/repos/${repo}/issues/${pr.number}/comments`, { body: fs.readFileSync(o['--body-file'], 'utf8') });
    return out(`${urlOf(pr.number)}#issuecomment-${c.id}`);
  }
  if (o.name === 'pr checks') {
    const list = await statuses(api, repo, pr.head.sha);
    if (!list.length) throw new Fail(`no checks reported on the '${pr.head.ref}' branch`);
    const rows = list.map((s) => ({ name: s.context, state: String(s.status).toUpperCase(), bucket: BUCKET[s.status] || 'fail', link: s.target_url ? new URL(s.target_url, `${remote.base}/`).href : urlOf(pr.number), workflow: '' }));
    out(rows);
    process.exitCode = rows.some((r) => r.bucket === 'fail') ? 1 : rows.some((r) => r.bucket === 'pending') ? 8 : 0;
    return undefined;
  }
  if (o.name === 'pr edit') {
    const label = o['--add-label'];
    if (!label) throw new Fail('--add-label 이 필요하다');
    const hit = (await pages(api, `/repos/${repo}/labels`)).find((l) => l.name === label);
    if (!hit) throw new Fail(`'${label}' not found`);
    await api('POST', `/repos/${repo}/issues/${pr.number}/labels`, { labels: [hit.id] });
    return out(urlOf(pr.number));
  }
  // pr merge — --match-head-commit 을 받으면 그 커밋일 때만, 없으면 방금 읽은 head 가 그대로일 때만 합친다. 머지 규칙을 건너뛰는 옵션은 두지 않는다.
  const how = ['--merge', '--squash', '--rebase'].filter((k) => o[k]);
  if (how.length > 1) throw new Fail('--merge, --squash, --rebase 중 하나만 준다');
  pr = await settled(api, repo, pr);
  if (pr.merged) throw new Fail(`#${pr.number} 는 이미 합쳐졌다`);
  const want = o['--match-head-commit'];
  if (want !== undefined && want.toLowerCase() !== pr.head.sha.toLowerCase()) throw new Fail(`#${pr.number} 의 head 가 확인한 커밋과 다르다 (확인 ${want.slice(0, 7)}, 지금 ${pr.head.sha.slice(0, 7)}). 머지하지 않았다`);
  await api('POST', `/repos/${repo}/pulls/${pr.number}/merge`, {
    do: (how[0] || '--merge').slice(2), head_commit_id: want === undefined ? pr.head.sha : want, delete_branch_after_merge: Boolean(o['--delete-branch']),
  });
  return out(`합쳤다: ${urlOf(pr.number)}`);
}

async function main() {
  const argv = process.argv.slice(2);
  const remote = parseRemote(originUrl());
  if (!remote) throw new Fail('origin 주소를 읽지 못했다');
  const kind = await probe(remote);
  // SSH 주소는 웹 주소를 짐작한 것이라, 답이 없어도 GitHub 별칭일 수 있다
  if (kind === 'other' || (kind === 'down' && !remote.http)) {
    const r = spawnSync('gh', argv, { stdio: 'inherit' });
    if (r.error) throw new Fail(`${remote.host} 는 Gitea 로 확인되지 않았고 gh 도 실행할 수 없다${remote.http ? '' : ' — Gitea 라면 origin 을 http(s) 주소로 바꾼다'}`);
    process.exitCode = r.status === null ? 1 : r.status;
    return;
  }
  if (kind === 'down') throw new Fail(`Gitea 에 닿지 못했다: ${remote.base}`);
  await run(parse(argv), remote);
}

main().catch((e) => {
  console.error(e instanceof Fail ? e.message : `Gitea 도구 오류: ${e.message}`);
  process.exitCode = 1;
});
