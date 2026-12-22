// 검증 장치 잠그기 — 채점 기준(검사 설정 · 승인된 스펙 · 기존 테스트의 기대값)이 바뀌었는지 찾는다.
// run-proof(증명 전) · ship-check(출시 전) · tools/lock.cjs 가 같은 비교를 쓴다.
//
// 항목: { id, kind, hard, title, before[], after[], fingerprint, approved }
//   hard = 증명 때부터 FAIL. 아니면 증명 때는 표시만 하고 출시 때 FAIL.
// 승인: <specsDir>/<NNN>/approval.json — gates(spec 관문) · changes(항목별, 지문이 같아야 유효)
// 일부러 속이는 것은 막지 못한다 (approve 를 스스로 부를 수 있다). README «검증 장치 잠그기» 참고.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { DEFAULTS, merge } = require('./config.cjs');

const CONFIG = 'vibe.config.json';
// 자유롭게 바꿔도 되는 칸. 나머지는 새 칸이 생겨도 기본으로 잠긴다.
const FREE_KEYS = ['workers', 'models', 'glossary', 'researchDir'];
const TEST_RE = /(^|\/)(tests?|__tests__|e2e)\/.*\.(py|cs|[cm]?[jt]sx?)$|\.(test|spec)\.[cm]?[jt]sx?$|(^|\/)test_[^/]*\.py$|_test\.py$|Tests?\.cs$|\.snap$/i;
const EXPECT_RE = /\bassert\w*\b|\bAssert\.|\bexpect\w*\s*[(.]|\.to(Be|Equal|Have|Contain|Match|Throw|Strict)|\.should\b|pytest\.(raises|approx)|status_code/;
const DRIVE_RE = /\bok\s*[:=]|\bev\.check\b|\bvia\s*:/;
const FEATURE_RE = /^\s*(specs|drive)\s*:/;

class LockError extends Error {}

const lf = (s) => String(s).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
const hash = (v) => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const dirPrefix = (d) => `${String(d).replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '')}/`;

function git(cwd, args) {
  const r = spawnSync('git', ['-c', 'core.quotePath=false', ...args], { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  return { ok: r.status === 0, out: r.stdout || '' };
}
function must(cwd, args, what) {
  const r = git(cwd, args);
  if (!r.ok) throw new LockError(`${what} — git ${args[0]} 실패`);
  return r.out;
}

function readNow(root, rel) {
  const p = path.join(root, rel);
  return fs.existsSync(p) && fs.statSync(p).isFile() ? lf(fs.readFileSync(p, 'utf8')) : null;
}
function readAt(root, rev, rel) {
  const r = git(root, ['show', `${rev}:./${rel}`]);
  return r.ok ? lf(r.out) : null;
}
function parseJson(text, name) {
  let v;
  try {
    v = JSON.parse(text);
  } catch (e) {
    throw new LockError(`${name} 을 JSON 으로 읽지 못했다: ${e.message}`);
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new LockError(`${name} 은 JSON 객체여야 한다`);
  return v;
}

/** 비교 시작점(merge-base). 작업 폴더의 worktree.base 는 믿지 않는다 — 자기 브랜치로 바꾸면 차이가 사라진다 */
function resolveBase(cfg, fallback) {
  const { root } = cfg;
  const originHead = git(root, ['symbolic-ref', '-q', '--short', 'refs/remotes/origin/HEAD']);
  let text;
  if (originHead.ok) {
    text = readAt(root, originHead.out.trim(), CONFIG);
  } else {
    const prefix = git(root, ['rev-parse', '--show-prefix']).out.trim();
    text = readNow(path.join(cfg.mainRoot, prefix), CONFIG);
  }
  const shared = text === null ? {} : parseJson(text, `기준 쪽 ${CONFIG}`);
  const wanted = (shared.worktree && shared.worktree.base) || DEFAULTS.worktree.base;
  // fallback(ship-check --base)은 정해진 기준이 없는 저장소에서만 쓴다
  for (const ref of [wanted, fallback].filter(Boolean)) {
    if (!git(root, ['rev-parse', '--verify', '-q', `${ref}^{commit}`]).ok) continue;
    const mb = git(root, ['merge-base', ref, 'HEAD']);
    if (mb.ok) return { ref, sha: mb.out.trim() };
  }
  throw new LockError(`비교할 기준 브랜치를 정하지 못했다: ${wanted} — git fetch 뒤 다시`);
}

/** [{ status: A|M|D|R, file, from }] — 커밋 · 작업 중 · 새 파일 모두, 프로젝트 루트 기준 경로 */
function changedFiles(root, sha) {
  const parts = must(root, ['diff', '--relative', '--name-status', '-z', '-M', sha, '--'], '바뀐 파일을 읽지 못했다').split('\0');
  const out = [];
  for (let i = 0; i < parts.length - 1;) {
    const status = parts[i++][0];
    const from = parts[i++];
    const file = status === 'R' || status === 'C' ? parts[i++] : from;
    out.push({ status, from, file });
  }
  const others = must(root, ['ls-files', '--others', '--exclude-standard', '-z'], '새 파일을 읽지 못했다').split('\0').filter(Boolean);
  for (const f of others) out.push({ status: 'A', from: f, file: f });
  return out;
}

/** 스펙에서 잠그는 줄: { 'SC-001': 원문, 'FR-001': 원문 }. 같은 번호가 또 있으면 이어 붙여 둘 다 잠근다 */
function specItems(text) {
  const out = {};
  const re = /\*\*((?:SC|FR)-\d+[a-z]?)\*\*\s*:?\s*([\s\S]+?)(?=\n\s*[-*]\s*\*\*(?:SC|FR)-|\n#|\n\s*\n|$)/gi;
  for (const m of lf(text || '').matchAll(re)) {
    const body = m[2].replace(/\s+/g, ' ').trim();
    out[m[1]] = out[m[1]] ? `${out[m[1]]} / ${body}` : body;
  }
  return out;
}

function stable(v) {
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])]));
  return v;
}
function flatten(v, at = '', out = {}) {
  for (const [k, x] of Object.entries(v)) {
    const key = at ? `${at}.${k}` : k;
    if (x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).length) flatten(x, key, out);
    else out[key] = JSON.stringify(stable(x));
  }
  return out;
}

function item(kind, name, hard, title, before, after, extra = {}) {
  const id = `${kind}:${name}`;
  return { id, kind, hard, title, before, after, fingerprint: hash([id, before, after]), approved: null, ...extra };
}
function diffMap(a, b) {
  const before = [];
  const after = [];
  for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    if (a[k] === b[k]) continue;
    before.push(`${k}: ${a[k] === undefined ? '(없음)' : a[k]}`);
    after.push(`${k}: ${b[k] === undefined ? '(없음)' : b[k]}`);
  }
  return { before, after };
}

function configItems(root, sha) {
  const [was, now] = [readAt(root, sha, CONFIG), readNow(root, CONFIG)];
  if (was === now) return [];
  const view = (text, name) => {
    const v = merge(DEFAULTS, text === null ? {} : parseJson(text, name));
    for (const k of FREE_KEYS) delete v[k];
    return flatten(v);
  };
  const { before, after } = diffMap(view(was, `기준 쪽 ${CONFIG}`), view(now, CONFIG));
  return before.map((b, i) => {
    const key = b.slice(0, b.indexOf(': '));
    return item('config', key, true, `검사 설정 ${key}`, [b.slice(key.length + 2)], [after[i].slice(key.length + 2)]);
  });
}

const isPathIn = (list, f) => list.some((p) => (p.endsWith('/') ? f.startsWith(p) : f === p));

/** 있던 줄 중 없어진 것 · 새로 생긴 것 (자리만 옮긴 줄은 세지 않는다) */
function lineDiff(was, now) {
  const count = new Map();
  const lines = (t) => (t || '').split('\n').map((l) => l.trim()).filter(Boolean);
  for (const l of lines(now)) count.set(l, (count.get(l) || 0) + 1);
  const gone = [];
  for (const l of lines(was)) {
    if (count.get(l)) count.set(l, count.get(l) - 1);
    else gone.push(l);
  }
  return { gone, fresh: [...count].flatMap(([l, n]) => Array(n).fill(l)) };
}

function readApproval(root, specsDir, name) {
  const rel = `${specsDir}${name}/approval.json`;
  const text = readNow(root, rel);
  if (text === null) return null;
  const v = parseJson(text, rel);
  for (const k of ['gates', 'changes']) if (v[k] !== undefined && !Array.isArray(v[k])) throw new LockError(`${rel}: ${k} 는 배열이어야 한다`);
  const spec = (v.gates || []).filter((g) => g && g.gate === 'spec').pop();
  if (spec && (!spec.items || typeof spec.items !== 'object')) throw new LockError(`${rel}: spec 관문 기록에 items 가 없다`);
  return { version: 1, gates: v.gates || [], changes: v.changes || [], spec: spec || null };
}

function specItem(root, name, specsDir, sha, hard) {
  const rel = `${specsDir}${name}/spec.md`;
  const now = readNow(root, rel);
  const approval = readApproval(root, specsDir, name);
  const was = sha ? readAt(root, sha, rel) : null;
  const ref = approval && approval.spec ? approval.spec.items : was === null ? null : specItems(was);
  if (!ref) {
    if (now === null) return null;
    return item('spec', name, hard, `스펙 ${name}: 승인 기록이 없다 — spec 관문을 다시 보이고 승인을 받는다`, [], Object.entries(specItems(now)).map(([k, v]) => `${k}: ${v}`), { noRecord: true });
  }
  const { before, after } = diffMap(ref, specItems(now));
  return before.length ? item('spec', name, hard, `스펙 ${name}: ${approval && approval.spec ? '승인한 문장과 다르다' : '기준 브랜치와 다르다'}`, before, after) : null;
}

/**
 * @param specs 지금 증명하는 기능 폴더 이름 (없으면 모두 «다른 기능»)
 * @returns {{ skipped: string|null, base, items, notes }}
 */
function checkLock({ cfg, specs = null, fallbackBase = null }) {
  const { root } = cfg;
  const own = specs ? path.basename(String(specs).replace(/\\/g, '/')) : null;
  if (!git(root, ['rev-parse', '--git-dir']).ok) {
    const dir = dirPrefix(cfg.specsDir);
    const it = own && readApproval(root, dir, own) ? specItem(root, own, dir, null, true) : null;
    return { skipped: 'git 저장소가 아니라 기준과 비교하지 못했다', base: null, items: it ? [it] : [], notes: [] };
  }
  const base = resolveBase(cfg, fallbackBase);
  const baseText = readAt(root, base.sha, CONFIG);
  // 폴더 이름도 기준 쪽 설정에서 — 지금 설정에서 읽으면 폴더를 옮겨 피해 간다 (바뀐 것은 configItems 가 잡는다)
  const bcfg = merge(DEFAULTS, baseText === null ? {} : parseJson(baseText, `기준 쪽 ${CONFIG}`));
  const specsDir = dirPrefix(bcfg.specsDir);
  const drives = dirPrefix(bcfg.drivesDir);
  const features = dirPrefix(bcfg.featuresDir);
  const lockPaths = [...new Set([bcfg, cfg].flatMap((c) => (c.lock && c.lock.paths) || []))];
  const files = changedFiles(root, base.sha);
  const items = configItems(root, base.sha);
  const notes = [];

  const names = new Set(own ? [own] : []);
  for (const f of files) {
    for (const p of [f.from, f.file]) {
      const m = p.startsWith(specsDir) && p.slice(specsDir.length).match(/^([^/]+)\/spec\.md$/);
      if (m) names.add(m[1]);
    }
  }
  for (const n of names) {
    const it = specItem(root, n, specsDir, base.sha, n === own);
    if (it) items.push(it);
  }

  for (const f of files) {
    if (f.status === 'A' || f.status === 'C') {
      if (isPathIn(lockPaths, f.file)) items.push(item('path', f.file, true, `잠근 파일이 새로 생김: ${f.file}`, ['(없음)'], [hash(readNow(root, f.file))]));
      continue;
    }
    if (isPathIn(lockPaths, f.from)) {
      const was = readAt(root, base.sha, f.from);
      const now = readNow(root, f.file);
      const d = lineDiff(was, now);
      if (was !== now || f.status === 'R') items.push(item('path', f.from, true, `잠근 파일 변경: ${f.from}`, d.gone, d.fresh, { fingerprint: hash([f.from, was, f.file, now]) }));
      continue;
    }
    const re = f.from.startsWith(drives) ? new RegExp(`${EXPECT_RE.source}|${DRIVE_RE.source}`)
      : f.from.startsWith(features) ? FEATURE_RE
        : TEST_RE.test(f.from) ? (/\.snap$/i.test(f.from) ? /./ : EXPECT_RE) : null;
    if (!re) continue;
    const now = f.status === 'D' ? null : readNow(root, f.file);
    const { gone, fresh } = lineDiff(readAt(root, base.sha, f.from), now);
    if (now === null) {
      items.push(item('test', f.from, false, `기존 테스트 파일 삭제: ${f.from}`, gone.filter((l) => re.test(l)), ['(파일 없음)']));
      continue;
    }
    const before = gone.filter((l) => re.test(l));
    if (before.length) items.push(item('test', f.from, false, `기존 테스트 기대값: ${f.from}`, before, fresh.filter((l) => re.test(l))));
    else if (gone.length) notes.push(`${f.from}: 기대값으로 보이지 않는 기존 줄 ${gone.length}개가 바뀜`);
  }

  const specRoot = path.join(root, specsDir);
  const approvals = fs.existsSync(specRoot)
    ? fs.readdirSync(specRoot).map((n) => readApproval(root, specsDir, n)).filter(Boolean).flatMap((a) => a.changes) : [];
  // 스펙은 관문(gates) 기록으로만 승인한다
  for (const it of items) if (it.kind !== 'spec') it.approved = approvals.find((a) => a && a.id === it.id && a.fingerprint === it.fingerprint) || null;
  return { skipped: null, base, items, notes };
}

/** 사람용 줄. 앞의 3개만 보이고 나머지는 개수로 */
function describe(it) {
  const clip = (l) => (l.length > 200 ? `${l.slice(0, 200)}…` : l);
  const part = (label, arr) => [...arr.slice(0, 3).map((l) => `      ${label}: ${clip(l)}`), ...(arr.length > 3 ? [`      ${label}: … 외 ${arr.length - 3}줄`] : [])];
  return [`${it.title}  [${it.id}]`, ...part('전', it.before), ...part('후', it.after)].join('\n');
}

module.exports = { LockError, FREE_KEYS, checkLock, describe, specItems, readApproval, dirPrefix, git };
