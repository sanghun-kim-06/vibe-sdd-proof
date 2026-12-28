#!/usr/bin/env node
// 채점 기준(검사 설정 · 승인된 스펙 · 기존 테스트의 기대값)이 바뀌었는지 보고, 사람이 승인한 것을 기록한다.
//
//   node tools/lock.cjs check   [--specs NNN-slug] [--json]
//   node tools/lock.cjs approve --specs NNN-slug --gate spec                      (spec 관문에서 «승인» 을 받은 직후)
//   node tools/lock.cjs approve --specs NNN-slug --id <항목 id> --reason "<이유>"  (전후를 보이고 승인받은 항목 하나)
//   approve 에 --from <PM 세션 id> 를 더하면, 그 PM 대화에서 사용자가 직접 답했고 승인할 문장을 다 보았을 때만 기록한다 (lib/relay.cjs)
//
// approve 는 사용자의 명시적 승인을 받은 메인 채팅만 부른다. builder · judge · runner 는 부르지 않는다.
// 종료: 0 = 통과 · 기록함, 1 = 승인 필요, 2 = 사용법 · 도구 오류
const fs = require('fs');
const path = require('path');
const { loadConfig } = require('../lib/config.cjs');
const { checkLock, describe, specItems, readApproval, dirPrefix, git } = require('../lib/lock.cjs');
const { findReply, specDiff, unseenLines } = require('../lib/relay.cjs');

const [cmd, ...rest] = process.argv.slice(2);
function arg(name) {
  const i = rest.indexOf(`--${name}`);
  const v = i >= 0 ? rest[i + 1] : null;
  return v && !v.startsWith('--') ? v : null;
}

/** --from: PM 대화에서 찾은 답. 없으면 기록하지 않는다 */
function relayed(specs) {
  if (!rest.includes('--from')) return null;
  const session = arg('from');
  if (!session) throw new Error('--from 뒤에 PM 세션 id 가 필요하다');
  const r = findReply({ session, feature: specs });
  if (!r) throw new Error(`PM 대화에 [vibe ${specs}] 에 대한 사람의 답이 없다 — 사용자에게 직접 묻는다`);
  return { shown: r.shown, via: { session, uuid: r.uuid, at: r.at, said: r.said } };
}

function approve(cfg, specs) {
  const dir = path.join(cfg.root, dirPrefix(cfg.specsDir), specs);
  const specFile = path.join(dir, 'spec.md');
  if (!fs.existsSync(specFile)) throw new Error(`spec.md 없음: ${specFile}`);
  const record = readApproval(cfg.root, dirPrefix(cfg.specsDir), specs) || { version: 1, gates: [], changes: [] };
  delete record.spec;
  const stamp = { at: new Date().toISOString(), by: git(cfg.root, ['config', 'user.name']).out.trim() || null };
  const from = relayed(specs);
  const via = from ? { via: from.via } : {};
  let done;
  if (arg('gate') === 'spec') {
    const items = specItems(fs.readFileSync(specFile, 'utf8'));
    if (!Object.keys(items).some((k) => /^SC-/i.test(k))) throw new Error('spec 에 SC 없음');
    const differ = from ? specDiff(from.shown, items) : [];
    if (differ.length) throw new Error(`사용자가 본 문장과 지금 스펙이 다르다: ${differ.join(', ')} — 지금 스펙을 한 줄에 하나씩 그대로 보이고 다시 답을 받는다`);
    record.gates.push({ gate: 'spec', ...stamp, items, ...via });
    done = `spec 관문 승인 기록 — ${Object.keys(items).length}개 문장`;
  } else {
    const [id, reason] = [arg('id'), arg('reason')];
    if (!id || !reason) throw new Error('--gate spec 또는 --id 와 --reason 이 필요하다');
    const it = checkLock({ cfg, specs }).items.find((x) => x.id === id);
    if (!it) throw new Error(`지금 바뀐 항목에 없다: ${id}`);
    if (it.kind === 'spec') throw new Error('스펙은 --gate spec 으로 승인한다');
    if (from) {
      const lines = [...it.before, ...it.after];
      if (!lines.length) throw new Error(`전후 줄이 없는 항목은 --from 으로 확인할 수 없다: ${id} — 사용자에게 직접 묻는다`);
      if (!from.shown.includes(id)) throw new Error(`사용자가 본 글에 항목 id 가 없다: ${id} — id 와 전후를 보이고 다시 답을 받는다`);
      const unseen = unseenLines(from.shown, lines);
      if (unseen.length) throw new Error(`사용자에게 보이지 않은 전후 줄 ${unseen.length}개: ${id} — 전후를 줄이지 말고 보이고 다시 답을 받는다`);
    }
    record.changes.push({ id, fingerprint: it.fingerprint, reason, ...stamp, ...via });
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
  else throw new Error('사용: node tools/lock.cjs check [--specs NNN-slug] [--json] | approve --specs NNN-slug (--gate spec | --id <id> --reason "<이유>") [--from <PM 세션 id>]');
} catch (e) {
  console.error(String(e.message || e));
  process.exitCode = 2;
}
