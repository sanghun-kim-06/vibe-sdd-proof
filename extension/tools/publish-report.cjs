#!/usr/bin/env node
// 증명 보고서를 PR 에 올린다 — 폰으로 PR 을 열어도 SC 표와 캡처가 보이게.
//
//   node tools/publish-report.cjs --specs 002-greeting [--run <runId>] [--pr <번호|브랜치>] [--dry-run]
//
// 1. <evidenceDir>/<runId>/<feature>/ 의 result.json · PNG 를 읽는다 (--run 없으면 가장 최근 실행)
// 2. 캡처를 같은 저장소의 `vibe-proof` 브랜치(코드와 섞이지 않는 고아 브랜치)에 올린다
// 3. 쉬운 말 요약 + SC 표 + 캡처를 PR 댓글로 단다
// --dry-run 이면 올리지 않고 댓글 본문만 찍는다.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { loadConfig } = require('../lib/config.cjs');
const { resolveAutoProof } = require('./resolve-auto-proof.cjs');
const { ghSpawn } = require('../lib/gh.cjs');

const BRANCH = 'vibe-proof';
const MAX_SHOTS = 12;

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : null;
}
function run(cmd, args, opts = {}) {
  const r = cmd === 'gh' ? ghSpawn(args, opts) : spawnSync(cmd, args, { encoding: 'utf8', ...opts });
  if (r.status !== 0 && !opts.allowFail) {
    throw new Error(`${cmd} ${args.join(' ')} 실패: ${(r.stderr || r.stdout || '').trim().split('\n').slice(-3).join(' | ')}`);
  }
  return (r.stdout || '').trim();
}

const cfg = loadConfig();
const specs = arg('specs');
if (!specs) {
  console.error('사용: node tools/publish-report.cjs --specs <NNN-dir> [--run <runId>] [--pr <번호|브랜치>] [--dry-run]');
  process.exit(2);
}
const dry = process.argv.includes('--dry-run');

// 증명한 커밋 — 댓글 표식에 적어 verify-seal 이 «낡은 증명» 을 가려낸다. 커밋 안 된 변경이 있으면 이 SHA 가 증명한 코드를 가리키지 못하므로 댓글을 달지 않는다.
const headSha = run('git', ['rev-parse', 'HEAD'], { cwd: cfg.root, allowFail: true });
const dirty = run('git', ['status', '--porcelain', '-uno'], { cwd: cfg.root, allowFail: true });
if (dirty && !dry) {
  console.error(`커밋 안 된 변경이 있다 — 증명한 코드와 커밋이 달라 댓글을 달지 않는다. 커밋한 뒤 run-proof 부터 다시 돌려라:\n${dirty.split('\n').slice(0, 5).map((l) => `  ${l}`).join('\n')}`);
  process.exit(1);
}

// 1. 보고서 찾기
const feature = resolveAutoProof(specs, cfg)[0];
if (!feature) {
  console.error(`drive 없음: ${specs}`);
  process.exit(1);
}
const evRoot = cfg.abs(cfg.evidenceDir);
let runId = arg('run');
if (!runId) {
  const runs = fs.existsSync(evRoot) ? fs.readdirSync(evRoot)
    .filter((d) => fs.existsSync(path.join(evRoot, d, feature.featureId, 'result.json')))
    .map((d) => ({ d, t: fs.statSync(path.join(evRoot, d, feature.featureId, 'result.json')).mtimeMs }))
    .sort((a, b) => b.t - a.t) : [];
  if (!runs.length) {
    console.error(`보고서 없음: ${evRoot}/*/${feature.featureId}/result.json — 먼저 /speckit.vibe.proof`);
    process.exit(1);
  }
  runId = runs[0].d;
}
const outDir = path.join(evRoot, runId, feature.featureId);
const result = JSON.parse(fs.readFileSync(path.join(outDir, 'result.json'), 'utf8'));
const sc = result.sc || [];
const shots = (result.shots || []).filter((s) => fs.existsSync(path.join(outDir, s.file)));

// 2. 캡처 올리기 (vibe-proof 브랜치)
const repo = dry ? 'OWNER/REPO' : run('gh', ['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner'], { cwd: cfg.root });
const dest = `${specs}/${runId}`;
const urlOf = (file) => `https://github.com/${repo}/blob/${BRANCH}/${dest}/${encodeURIComponent(file)}?raw=true`;

if (!dry && shots.length) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-proof-'));
  try {
    run('git', ['fetch', '-q', 'origin', BRANCH], { cwd: cfg.root, allowFail: true });
    const hasRemote = run('git', ['ls-remote', '--heads', 'origin', BRANCH], { cwd: cfg.root }) !== '';
    if (hasRemote) {
      run('git', ['worktree', 'add', '-q', '-B', BRANCH, tmp, `origin/${BRANCH}`], { cwd: cfg.root });
    } else {
      run('git', ['worktree', 'add', '-q', '--detach', tmp], { cwd: cfg.root });
      run('git', ['checkout', '-q', '--orphan', BRANCH], { cwd: tmp });
      run('git', ['rm', '-rq', '--cached', '.'], { cwd: tmp, allowFail: true });
      for (const e of fs.readdirSync(tmp)) if (e !== '.git') fs.rmSync(path.join(tmp, e), { recursive: true, force: true });
      fs.writeFileSync(path.join(tmp, 'README.md'), '# vibe-proof\n\n증명 보고서 캡처만 모아 두는 브랜치. 코드와 섞이지 않는다. 지워도 앱에는 영향 없다.\n');
    }
    const to = path.join(tmp, dest);
    fs.mkdirSync(to, { recursive: true });
    for (const s of shots) fs.copyFileSync(path.join(outDir, s.file), path.join(to, s.file));
    fs.copyFileSync(path.join(outDir, 'result.json'), path.join(to, 'result.json'));
    run('git', ['add', '-A'], { cwd: tmp });
    run('git', ['commit', '-q', '-m', `proof: ${dest}`], { cwd: tmp, allowFail: true });
    run('git', ['push', '-q', 'origin', `${BRANCH}:${BRANCH}`], { cwd: tmp });
  } finally {
    run('git', ['worktree', 'remove', '--force', tmp], { cwd: cfg.root, allowFail: true });
  }
}

// 3. 댓글 본문
const count = (r) => sc.filter((x) => x.result === r).length;
const mark = { ok: '✅', fail: '❌', na: '➖' };
const via = { screen: '화면', test: '테스트', na: '면제' };
const checksFile0 = path.join(outDir, 'checks.json');
const checksRes = fs.existsSync(checksFile0) ? JSON.parse(fs.readFileSync(checksFile0, 'utf8')) : null;
const okAll = result.ok && !count('fail') && (!checksRes || checksRes.ok);
const esc = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

const lines = [];
lines.push(`<!-- vibe-proof:${specs}${headSha ? ` head=${headSha}` : ''} -->`);
lines.push(`### ${okAll ? '✅' : '❌'} 증명 보고서 — ${specs}`);
lines.push('');
lines.push(okAll
  ? `요구한 ${sc.length}개 중 **${count('ok')}개 확인됨**${count('na') ? ` (면제 ${count('na')}개)` : ''} · 캡처 ${shots.length}장`
  : `요구한 ${sc.length}개 중 **${count('fail')}개가 아직 안 됨** · 확인 ${count('ok')}개 · 캡처 ${shots.length}장`);
lines.push('');
const checksFile = path.join(outDir, 'checks.json');
if (fs.existsSync(checksFile)) {
  const { summaryLine } = require('./run-checks.cjs');
  lines.push(summaryLine(JSON.parse(fs.readFileSync(checksFile, 'utf8'))));
  lines.push('');
}
lines.push('| | 무엇을 | 어떻게 확인 | 근거 |');
lines.push('|---|---|---|---|');
for (const r of sc) {
  lines.push(`| ${mark[r.result] || '?'} ${r.sc} | ${esc(r.body)} | ${esc(String(r.via).split('+').map((v) => via[v] || v).join('+'))} | ${esc(r.evidence).slice(0, 160)} |`);
}
lines.push('');
if (shots.length) {
  lines.push('<details open><summary>화면 캡처</summary>');
  lines.push('');
  for (const s of shots.slice(0, MAX_SHOTS)) {
    lines.push(`**${esc(s.id)} · ${esc(s.title)}**`);
    lines.push('');
    lines.push(`<img src="${urlOf(s.file)}" width="480" alt="${esc(s.title)}">`);
    lines.push('');
  }
  if (shots.length > MAX_SHOTS) lines.push(`… 나머지 ${shots.length - MAX_SHOTS}장은 \`${BRANCH}\` 브랜치 \`${dest}/\``);
  lines.push('</details>');
  lines.push('');
}
lines.push(`실행 \`${runId}\` · 근거가 위 문장을 정말 재는지는 사람이 한 번 봐 주세요.`);
const body = lines.join('\n');

if (dry) {
  console.log(body);
  process.exit(0);
}

const bodyFile = path.join(os.tmpdir(), `vibe-proof-${Date.now()}.md`);
fs.writeFileSync(bodyFile, body, 'utf8');
try {
  const pr = arg('pr');
  const prArgs = pr ? [pr] : [];
  const url = run('gh', ['pr', 'comment', ...prArgs, '--body-file', bodyFile], { cwd: cfg.root });
  console.log(`PR 댓글: ${url}`);
} finally {
  fs.rmSync(bodyFile, { force: true });
}
