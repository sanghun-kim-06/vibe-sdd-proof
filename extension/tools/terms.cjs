#!/usr/bin/env node
// spec 관문의 «새로 생긴 말» — spec 의 «» 로 묶인 말을 용어집과 대조하고, 확정된 말을 용어집에 한 줄 더한다.
//
//   node tools/terms.cjs check --specs 002-greeting [--json]
//       spec.md 의 «말» 중 용어집 첫 칸에 없는 것을 찾는다. 용어집 경로는 vibe.config.json 의 glossary (기본 docs/glossary.md).
//       용어집이 없으면 «건너뜀» (exit 0). 후보일 뿐이다 — 화면 문구(«저장됨») 와 새 용어를 가리는 것은 judge 몫.
//   node tools/terms.cjs add --term 밀린시간 --easy "마감에서 지금까지 몇 분이 지났는지" [--code minutes_late]
//       용어집의 첫 표 끝에 한 줄을 더한다. 이미 있는 말이면 건드리지 않는다. 표가 3칸이 아니면 코드 칸은 쓰지 않는다.
//
// 용어집에 «현장 말» 칸은 두지 않는다 (사용자 결정). 칸은 «말 | 쉬운 풀이 | 코드 이름» 이다.
const fs = require('fs');
const path = require('path');
const { loadConfig } = require('../lib/config.cjs');

const clean = (s) => String(s).replace(/[*`]/g, '').trim();
const isSep = (l) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l);
const cells = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\x5c)\|/).map((c) => c.trim());

/** 용어집 본문 → { terms: Set<첫 칸의 말>, tables: [{ headerIdx, cols, lastIdx }] } */
function parseGlossary(text) {
  const lines = text.split(/\r?\n/);
  const terms = new Set();
  const tables = [];
  for (let i = 0; i < lines.length - 1; i++) {
    if (!lines[i].includes('|') || !isSep(lines[i + 1])) continue;
    const cols = cells(lines[i]).length;
    let j = i + 2;
    while (j < lines.length && lines[j].trim().startsWith('|')) {
      const first = clean(cells(lines[j])[0] || '');
      if (first) terms.add(first);
      j++;
    }
    tables.push({ headerIdx: i, cols, lastIdx: j - 1 });
    i = j - 1;
  }
  return { lines, terms, tables };
}

/** spec 본문의 «말» 들 (처음 나온 순서, 중복 없이) */
function termsInSpec(text) {
  const out = [];
  for (const m of text.matchAll(/«([^»\n]{1,40})»/g)) {
    const t = m[1].trim();
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

function checkTerms(specText, glossaryText) {
  const g = parseGlossary(glossaryText);
  const all = termsInSpec(specText);
  return { all, known: all.filter((t) => g.terms.has(t)), fresh: all.filter((t) => !g.terms.has(t)) };
}

/** 용어집에 한 줄 더한 새 본문. 이미 있으면 { text, added:false } */
function addTerm(glossaryText, { term, easy, code = '' }) {
  const g = parseGlossary(glossaryText);
  if (g.terms.has(clean(term))) return { text: glossaryText, added: false };
  if (!g.tables.length) throw new Error('용어집에 표가 없다 — 표 머리(| 말 | 쉬운 풀이 | 코드 이름 |)부터 만든다');
  const t = g.tables[0];
  const esc = (s) => String(s).replace(/\|/g, '\x5c|').replace(/\r?\n/g, ' ').trim();
  const row = t.cols >= 3 ? `| ${esc(term)} | ${esc(easy)} | ${esc(code)} |` : `| ${esc(term)} | ${esc(easy)} |`;
  const eol = glossaryText.includes('\r\n') ? '\r\n' : '\n';
  g.lines.splice(t.lastIdx + 1, 0, row);
  return { text: g.lines.join(eol), added: true, row };
}

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : null;
}

function main() {
  const cmd = process.argv[2];
  const cfg = loadConfig();
  const gPath = cfg.abs(cfg.glossary || 'docs/glossary.md');
  if (!['check', 'add'].includes(cmd)) {
    console.error('사용: node tools/terms.cjs check --specs <NNN-dir> [--json] | add --term <말> --easy <쉬운 풀이> [--code <코드 이름>]');
    process.exit(2);
  }
  if (!fs.existsSync(gPath)) {
    console.log(`용어집 없음 (${path.relative(cfg.root, gPath)}) — 새 말 확인을 건너뜀`);
    process.exit(0);
  }
  const gText = fs.readFileSync(gPath, 'utf8');
  if (cmd === 'check') {
    const specs = arg('specs');
    const specFile = specs && path.join(cfg.abs(cfg.specsDir), specs, 'spec.md');
    if (!specFile || !fs.existsSync(specFile)) {
      console.error(`spec 없음: ${specFile || '--specs 필요'}`);
      process.exit(2);
    }
    const r = checkTerms(fs.readFileSync(specFile, 'utf8'), gText);
    if (process.argv.includes('--json')) console.log(JSON.stringify({ glossary: path.relative(cfg.root, gPath), ...r }, null, 2));
    else console.log(r.fresh.length ? `용어집에 없는 말 ${r.fresh.length}개: ${r.fresh.map((t) => `«${t}»`).join(', ')}` : '용어집에 없는 말 없음');
    process.exit(0);
  }
  const term = arg('term');
  const easy = arg('easy');
  if (!term || !easy) {
    console.error('--term 과 --easy 가 필요하다');
    process.exit(2);
  }
  try {
    const r = addTerm(gText, { term, easy, code: arg('code') || '' });
    if (r.added) fs.writeFileSync(gPath, r.text);
    console.log(r.added ? `용어집에 더함: ${r.row}` : `이미 있는 말: «${term}» — 그대로 둠`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

if (require.main === module) main();

module.exports = { parseGlossary, termsInSpec, checkTerms, addTerm };
