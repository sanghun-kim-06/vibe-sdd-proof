#!/usr/bin/env node
// 채점 기준(검사 설정 · 승인된 스펙 · 기존 테스트의 기대값)이 바뀌었는지 보고, 사람이 승인한 것을 기록한다.
//
//   node tools/lock.cjs check   [--specs NNN-slug] [--json]
//   node tools/lock.cjs approve --specs NNN-slug --gate spec                      (spec 관문에서 «승인» 을 받은 직후)
//   node tools/lock.cjs approve --specs NNN-slug --id <항목 id> --reason "<이유>"  (전후를 보이고 승인받은 항목 하나)
//
// approve 는 사용자의 명시적 승인을 받은 메인 채팅만 부른다. builder · judge · runner 는 부르지 않는다.
// 종료: 0 = 통과 · 기록함, 1 = 승인 필요, 2 = 사용법 · 도구 오류
const fs = require('fs');
const path = require('path');
const { loadConfig } = require('../lib/config.cjs');
const { checkLock, describe, specItems, readApproval, dirPrefix, git } = require('../lib/lock.cjs');

const [cmd, ...rest] = process.argv.slice(2);
function arg(name) {
  const i = rest.indexOf(`--${name}`);
  const v = i >= 0 ? rest[i + 1] : null;
  return v && !v.startsWith('--') ? v : null;
}

function approve(cfg, specs) {
  const dir = path.join(cfg.root, dirPrefix(cfg.specsDir), specs);
  const specFile = path.join(dir, 'spec.md');
  if (!fs.existsSync(specFile)) throw new Error(`spec.md 없음: ${specFile}`);
  const record = readApproval(cfg.root, dirPrefix(cfg.specsDir), specs) || { version: 1, gates: [], changes: [] };
  delete record.spec;
  const stamp = { at: new Date().toISOString(), by: git(cfg.root, ['config', 'user.name']).out.trim() || null };
  let done;
  if (arg('gate') === 'spec') {
    const items = specItems(fs.readFileSync(specFile, 'utf8'));
    if (!Object.keys(items).some((k) => /^SC-/i.test(k))) throw new Error('spec 에 SC 없음');
    record.gates.push({ gate: 'spec', ...stamp, items });
    done = `spec 관문 승인 기록 — ${Object.keys(items).length}개 문장`;
  } else {
    const [id, reason] = [arg('id'), arg('reason')];
    if (!id || !reason) throw new Error('--gate spec 또는 --id 와 --reason 이 필요하다');
    const it = checkLock({ cfg, specs }).items.find((x) => x.id === id);
    if (!it) throw new Error(`지금 바뀐 항목에 없다: ${id}`);
    if (it.kind === 'spec') throw new Error('스펙은 --gate spec 으로 승인한다');
    record.changes.push({ id, fingerprint: it.fingerprint, reason, ...stamp });
    done = `변경 승인 기록 — ${id}`;
  }
  fs.writeFileSync(path.join(dir, 'approval.json'), `${JSON.stringify(record, null, 2)}\n`);
  console.log(done);
}

try {
  const cfg = loadConfig();
  const specs = arg('specs') && path.basename(arg('specs').replace(/\\/g, '/'));
  if (cmd === 'check') {
    const r = checkLock({ cfg, specs });
    const open = r.items.filter((x) => !x.approved);
    if (rest.includes('--json')) console.log(JSON.stringify(r, null, 2));
    else {
      if (r.skipped) console.log(r.skipped);
      console.log(open.length ? `LOCK 승인 필요 ${open.length}건` : `LOCK OK${r.items.length ? ` — 승인된 변경 ${r.items.length}건` : ''}`);
      open.forEach((x) => console.log(`  - ${describe(x)}`));
      r.notes.forEach((n) => console.log(`참고: ${n}`));
    }
    process.exitCode = open.length ? 1 : 0;
  } else if (cmd === 'approve' && specs) approve(cfg, specs);
  else throw new Error('사용: node tools/lock.cjs check [--specs NNN-slug] [--json] | approve --specs NNN-slug (--gate spec | --id <id> --reason "<이유>")');
} catch (e) {
  console.error(String(e.message || e));
  process.exitCode = 2;
}
