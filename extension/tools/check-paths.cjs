#!/usr/bin/env node
// 기능 문서(spec · plan · tasks · quickstart …)와 그 기능의 증명 레시피 · drive 에 박힌 절대경로를 찾는다.
//
//   node tools/check-paths.cjs --specs 002-greeting
//
// 왜: 문서에 하네스 · 내 PC 의 절대경로(E:\…, /e/…, ~/.claude/…, 플러그인 캐시)를 쓰면
//     플러그인 업데이트 · 다른 PC 에서 그 명령이 깨지고 task 가 조용히 건너뛰어진다.
// 대신: 프로젝트 기준 상대경로, vibe 도구는 `.specify/extensions/vibe/…`, 판정은 `/speckit.vibe.proof`.
// 찾으면 exit 1 과 줄마다 바꿀 경로를 낸다.
const fs = require('fs');
const path = require('path');
const { loadConfig } = require('../lib/config.cjs');
const { resolveAutoProof } = require('./resolve-auto-proof.cjs');

const VIBE = '.specify/extensions/vibe';

const PATTERNS = [
  { re: /(?<![\w/])[A-Za-z]:[\\/][^\s`'")\]]*/g, what: 'Windows 절대경로' },
  { re: /(?<![\w.:/])\/[a-z]\/[^\s`'")\]]+/g, what: 'Git Bash 드라이브 경로' },
  { re: /~[\\/]\.(?:claude|cursor)[^\s`'")\]]*/g, what: '홈 폴더 설정 경로' },
  { re: /(?<![\w:/])\/(?:Users|home)\/[^\s`'")\]]+/g, what: '사용자 홈 경로' },
  { re: /\$\{?CLAUDE_PLUGIN_ROOT\}?[^\s`'")\]]*/g, what: '플러그인 설치 경로' },
];

function suggest(p) {
  const s = p.replace(/\\/g, '/');
  const m = s.match(/\/(?:extension\/)?(tools|scripts|lib)\/([\w.-]+\.cjs)/);
  if (m) return `${VIBE}/${m[1]}/${m[2]}`;
  return '프로젝트 기준 상대경로';
}

function checkPaths(specsDirName, cfg = loadConfig()) {
  const name = String(specsDirName).replace(/\\/g, '/').replace(/^.*\//, '');
  const dir = path.join(cfg.abs(cfg.specsDir), name);
  if (!fs.existsSync(dir)) throw new Error(`기능 폴더 없음: ${dir}`);
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.md')) files.push(p);
    }
  };
  walk(dir);
  // 이 기능의 증명 레시피 · drive 도 (커밋되는 파일이라 내 PC 경로가 남으면 안 된다)
  for (const f of resolveAutoProof(name, cfg)) {
    files.push(cfg.abs(f.featureMd));
    if (fs.existsSync(cfg.abs(f.drive))) files.push(cfg.abs(f.drive));
  }

  const hits = [];
  for (const p of files) {
    fs.readFileSync(p, 'utf8').split(/\r?\n/).forEach((line, i) => {
      const clean = line.replace(/https?:\/\/\S+/g, '');
      for (const { re, what } of PATTERNS) {
        for (const m of clean.matchAll(re)) {
          hits.push({ file: path.relative(cfg.root, p).replace(/\\/g, '/'), line: i + 1, path: m[0], what, use: suggest(m[0]) });
        }
      }
    });
  }
  return hits;
}

if (require.main === module) {
  const i = process.argv.indexOf('--specs');
  const specs = i >= 0 ? process.argv[i + 1] : null;
  if (!specs) {
    console.error('사용: node tools/check-paths.cjs --specs <NNN-dir>');
    process.exit(2);
  }
  try {
    const hits = checkPaths(specs);
    if (!hits.length) {
      console.log('PATHS OK — 절대경로 없음');
      process.exit(0);
    }
    console.error(`PATHS FAIL — 문서에 절대경로 ${hits.length}건 (다른 PC · 플러그인 업데이트에서 깨짐)`);
    for (const h of hits) console.error(`  - ${h.file}:${h.line} ${h.what} «${h.path}» → ${h.use}`);
    process.exit(1);
  } catch (e) {
    console.error(String(e.message || e));
    process.exit(2);
  }
}

module.exports = { checkPaths };
