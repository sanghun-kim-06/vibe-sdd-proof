#!/usr/bin/env node
// <specsDir>/<NNN-dir>/spec.md 에서 Success Criteria SC-### 를 읽는다.
//
//   node tools/parse-spec-sc.cjs --specs 010-my-feature
//
// SC 줄 형식:  - **SC-001**: 본문   (자동화 면제는 본문 끝에 [N/A: 이유])
const fs = require('fs');
const path = require('path');
const { loadConfig } = require('../lib/config.cjs');

function specPathOf(specsDirName, cfg = loadConfig()) {
  if (!specsDirName) throw new Error('specs 디렉터리 이름이 없다');
  const name = String(specsDirName).replace(/\\/g, '/').replace(/^.*\//, '');
  return path.join(cfg.abs(cfg.specsDir), name, 'spec.md');
}

function scId(num) {
  return `SC-${num.length >= 3 ? num : num.padStart(3, '0')}`;
}

function toEntry(num, rawBody) {
  const body = rawBody.replace(/\s+/g, ' ').trim();
  const na = body.match(/\[N\/A:\s*([^\]]+)\]/i);
  return {
    id: scId(num),
    body: body.replace(/\s*\[N\/A:[^\]]+\]/i, '').trim(),
    na: !!na,
    naReason: na ? na[1].trim() : null,
  };
}

/** @returns {{ id: string, body: string, na: boolean, naReason: string|null }[]} */
function parseSpecSc(specsDirName, cfg) {
  const specPath = specPathOf(specsDirName, cfg);
  if (!fs.existsSync(specPath)) throw new Error(`spec.md 없음: ${specPath}`);
  const text = fs.readFileSync(specPath, 'utf8');

  const section = text.match(/##+\s*Success Criteria[\s\S]*?(?=\n##\s|$)/i);
  const slice = section ? section[0] : text;

  const out = [];
  const re = /\*\*SC-(\d+)\*\*\s*:\s*([\s\S]+?)(?=\n\s*[-*]\s*\*\*SC-|\n#|\n\s*\n|$)/g;
  let m;
  while ((m = re.exec(slice)) !== null) out.push(toEntry(m[1], m[2]));

  const seen = new Set();
  return out.filter((e) => (seen.has(e.id) ? false : seen.add(e.id)));
}

/** 뼈대용 추정. 사람이 drive 에서 고친다. */
function guessVia(sc) {
  if (sc.na) return 'na';
  if (/화면|보이|보여|표시|문구|버튼|클릭|캡처|screen|visible|display|shown|\bUI\b/i.test(sc.body)) return 'screen';
  return 'test';
}

if (require.main === module) {
  const i = process.argv.indexOf('--specs');
  const specs = i >= 0 ? process.argv[i + 1] : null;
  try {
    const list = parseSpecSc(specs);
    if (!list.length) {
      console.error('SC 없음');
      process.exit(1);
    }
    console.log(JSON.stringify(list, null, 2));
  } catch (e) {
    console.error(String(e.message || e));
    process.exit(1);
  }
}

module.exports = { parseSpecSc, guessVia, specPathOf };
