#!/usr/bin/env node
// 증명 보고서를 PR 에 올린다 — 폰으로 PR 을 열어도 SC 표와 캡처가 보이게.
//
//   node tools/publish-report.cjs --specs 002-greeting [--run <runId>] [--pr <번호|브랜치>] [--allow-paths a,b] [--dry-run]
//
// 1. <evidenceDir>/<runId>/<feature>/ 의 result.json · PNG 를 읽는다 (--run 없으면 가장 최근 실행)
// 2. 캡처를 같은 저장소의 `vibe-proof` 브랜치(코드와 섞이지 않는 고아 브랜치)에 올린다
// 3. 쉬운 말 요약 + SC 표 + 캡처를 PR 댓글로 단다
// 댓글 표식의 head= 는 «댓글을 올리는 시점의 HEAD» 가 아니라 run-proof 가 seal.json 에 남긴 «증명한 커밋» 이다.
//   증명 뒤 허용 경로(lib/seal.cjs · specs/INDEX.md — verify-seal 과 같은 목록) 밖 파일이 바뀌었으면 댓글을 달지 않는다.
// --dry-run 이면 올리지 않고 댓글 본문만 찍는다 (거부 사유는 경고로만).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { loadConfig } = require('../lib/config.cjs');
const { resolveAutoProof } = require('./resolve-auto-proof.cjs');
const { ghSpawn, mayBeGitea } = require('../lib/gh.cjs');
const { DEFAULT_ALLOW, changedOutside } = require('../lib/seal.cjs');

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

// 봉인 — 증명한 커밋 (run-proof 가 증명 직전에 남긴 seal.json)
const headSha = run('git', ['rev-parse', 'HEAD'], { cwd: cfg.root, allowFail: true });
const dirty = run('git', ['status', '--porcelain', '-uno'], { cwd: cfg.root, allowFail: true });
const allowArg = arg('allow-paths');
const allow = allowArg ? allowArg.split(',').map((x) => x.trim()).filter(Boolean) : DEFAULT_ALLOW;
const sealFile = path.join(outDir, 'seal.json');
const seal = fs.existsSync(sealFile) ? JSON.parse(fs.readFileSync(sealFile, 'utf8')) : null;
const sealed = seal && seal.head ? seal.head.toLowerCase() : null;
const refusals = [];
const NL = '\n';
const list = (arr) => arr.slice(0, 5).map((l) => `  ${l}`).join(NL);
if (!sealed) {
  refusals.push('이 보고서에는 증명한 커밋(seal.json)이 없다 — 증명을 다시 돌려라 (run-proof)');
} else {
  if (seal.dirty && seal.dirty.length) refusals.push(`증명할 때 커밋 안 된 변경이 있었다 — 커밋한 뒤 증명을 다시 돌려라:
${list(seal.dirty)}`);
  if (headSha && sealed !== headSha.toLowerCase()) {
    const diff = changedOutside(cfg.root, sealed, headSha, allow);
    if (!diff) refusals.push(`증명한 커밋 ${sealed.slice(0, 7)} 에서 지금 ${headSha.slice(0, 7)} 까지 비교 못 한다 — 증명을 다시 돌려라`);
    else if (diff.outside.length) refusals.push(`증명(${sealed.slice(0, 7)}) 뒤 코드가 바뀌었다 — 허용 밖 파일 ${diff.outside.length}개: ${diff.outside.slice(0, 5).join(', ')} · 증명을 다시 돌려라 (run-proof)`);
  }
}
if (dirty) refusals.push(`지금 커밋 안 된 변경이 있다 — 커밋한 뒤 증명을 다시 돌려라:
${list(dirty.split(/\r?\n/))}`);
if (refusals.length) {
  const text = refusals.join(NL);
  if (!dry) {
    console.error(`댓글을 달지 않는다 — 올릴 증명이 지금 코드의 것이 아니다.
${text}`);
    process.exit(1);
  }
  console.error(`(dry-run 경고) ${text}`);
}
const markHead = sealed || headSha;

// 2. 캡처 올리기 (vibe-proof 브랜치)
const repo = dry ? 'OWNER/REPO' : run('gh', ['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner'], { cwd: cfg.root });
const dest = `${specs}/${runId}`;
const rawBase = !dry && mayBeGitea(cfg.root) ? run('gh', ['vibe-raw-base'], { cwd: cfg.root, allowFail: true }) : '';
const urlOf = (file) => (rawBase
  ? `${rawBase}/${BRANCH}/${dest}/${encodeURIComponent(file)}`
  : `https://github.com/${repo}/blob/${BRANCH}/${dest}/${encodeURIComponent(file)}?raw=true`);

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
const prepFile = path.join(outDir, 'prepare.json');
const prepRes = fs.existsSync(prepFile) ? JSON.parse(fs.readFileSync(prepFile, 'utf8')) : null;
const prepFailures = (prepRes && prepRes.failures) || [];
const okAll = result.ok && !count('fail') && (!checksRes || checksRes.ok) && !prepFailures.length;
const esc = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

const lines = [];
lines.push(`<!-- vibe-proof:${specs}${markHead ? ` head=${markHead}` : ''} -->`);
lines.push(`### ${okAll ? '✅' : '❌'} 증명 보고서 — ${specs}`);
lines.push('');
const ofN = `요구한 ${sc.length}개 중`;
if (prepFailures.length) {
  lines.push('준비 명령이 실패해 이 증명은 통과하지 못했습니다.');
  lines.push('');
  for (const f of prepFailures) lines.push(`- ${f}`);
  lines.push('');
}
lines.push(okAll || (prepFailures.length && !count('fail'))
  ? `${ofN} ${count('ok')}개가 확인됐습니다.${count('na') ? ` ${count('na')}개는 증명할 대상이 없어 건너뛰었습니다.` : ''} 화면 캡처는 ${shots.length}장입니다.`
  : `${ofN} ${count('fail')}개가 아직 되지 않았습니다. ${count('ok')}개는 확인됐고, 화면 캡처는 ${shots.length}장입니다.`);
lines.push('');
const checksFile = path.join(outDir, 'checks.json');
if (fs.existsSync(checksFile)) {
  const { summaryLine } = require('./run-checks.cjs');
  lines.push(summaryLine(JSON.parse(fs.readFileSync(checksFile, 'utf8'))));
  lines.push('');
}
const lockFile = path.join(outDir, 'lock.json');
const lockItems = fs.existsSync(lockFile) ? JSON.parse(fs.readFileSync(lockFile, 'utf8')).items : [];
if (lockItems.length) {
  lines.push(`채점 기준이 바뀐 곳이 ${lockItems.length}개 있습니다. 개발자 확인이 필요합니다.`);
  lines.push('');
  for (const x of lockItems) lines.push(`- ${esc(x.title)}${x.approved ? ` (승인 이유: ${esc(x.approved.reason)})` : ''}`);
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
    lines.push(`**${esc(s.id)}, ${esc(s.title)}**`);
    lines.push('');
    lines.push(`<img src="${urlOf(s.file)}" width="480" alt="${esc(s.title)}">`);
    lines.push('');
  }
  if (shots.length > MAX_SHOTS) lines.push(`나머지 ${shots.length - MAX_SHOTS}장은 \`${BRANCH}\` 브랜치의 \`${dest}/\` 에 있습니다.`);
  lines.push('</details>');
  lines.push('');
}
lines.push(`근거가 위 문장을 정말 재는지는 사람이 한 번 봐 주세요. 실행 번호는 \`${runId}\`입니다.`);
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
