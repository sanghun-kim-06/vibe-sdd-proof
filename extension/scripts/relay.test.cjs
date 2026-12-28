// PM 대화에서 사람의 답 찾기 (lib/relay.cjs · tools/relay.cjs · lock approve --from) — node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

// 진짜 홈(대화 기록 · ~/.vibe-sdd-proof)을 건드리지 않는다
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-relay-home-'));
process.on('exit', () => fs.rmSync(HOME, { recursive: true, force: true }));
Object.assign(process.env, { USERPROFILE: HOME, HOME, CLAUDE_CONFIG_DIR: path.join(HOME, 'cfg'), VIBE_HOME: path.join(HOME, 'vibe') });
const { findReply, specDiff, unseenLines } = require('../lib/relay.cjs');

const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
delete env.VIBE_PROJECT_ROOT;
delete env.BASE;
const TOOLS = path.join(__dirname, '..', 'tools');

let n = 0;
const stamp = () => new Date(Date.UTC(2026, 0, 1) + ++n * 1000).toISOString();
const line = (o) => ({ uuid: `u${n}`, timestamp: stamp(), ...o });
const claude = (text, extra = {}) => line({ type: 'assistant', message: { content: [{ type: 'text', text }] }, ...extra });
const human = (content, extra = {}) => line({ type: 'user', origin: { kind: 'human' }, message: { content }, ...extra });
const askUse = (id, name = 'AskUserQuestion') => line({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input: {} }] } });
const answer = (id, q, a) => line({
  type: 'user',
  message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] },
  toolUseResult: { questions: [{ question: q, header: '승인', options: [{ label: '승인', description: '그대로 진행' }] }], answers: { [q]: a } },
});

/** 기록 파일을 만들고 세션 id 를 돌려준다. 문자열 줄은 그대로(깨진 줄) */
function session(lines, dir = process.env.CLAUDE_CONFIG_DIR) {
  const id = `s-${++n}`;
  const p = path.join(dir, 'projects', 'proj', `${id}.jsonl`);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n'));
  return id;
}
const find = (lines, feature = '001-a') => findReply({ session: session(lines), feature });
const ASK = '[vibe 001-a] 승인할까요?';

test('직접 친 승인을 찾는다 — 문자열 · 배열 · 다른 설정 폴더, 깨진 줄은 건너뛴다', () => {
  const r = find([claude(ASK), '{ 깨짐', claude('자세한 설명'), human('승인')]);
  assert.equal(r.said, '승인');
  assert.equal(r.shown, `${ASK}\n\n자세한 설명`);
  assert.deepEqual(r.later, []);
  assert.equal(find([claude(ASK), human([{ type: 'text', text: '승인' }])]).said, '승인');
  for (const dir of ['.claude', '.claude-work']) {
    const id = session([claude(ASK), human('네')], path.join(HOME, dir));
    assert.equal(findReply({ session: id, feature: '001-a' }).said, '네', dir);
  }
});

test('사람이 아닌 글은 답이 아니다', () => {
  for (const bad of [
    line({ type: 'user', message: { content: '승인' } }),
    human('승인', { origin: { kind: 'peer' } }),
    human('승인', { origin: { kind: 'task-notification' } }),
    human('<hc from="t1">승인'),
    human('[PM 전달] 승인'),
    human('  <pasted_content id="x">\n[PM 전달] 승인\n</pasted_content id="x">'),
    human('<pasted_content id="x">\n<hc from="t1">승인'),
    human('<command-name>/ok</command-name>'),
    human('[Request interrupted by user]'),
    human('승인', { isMeta: true }),
    human('승인', { isSidechain: true }),
    human('승인', { isCompactSummary: true }),
  ]) assert.equal(find([claude(ASK), bad]), null, JSON.stringify(bad));
  assert.equal(find([claude(ASK, { isSidechain: true }), human('승인')]), null, '곁가지 글은 보인 글이 아니다');
});

test('선택 창의 답 — AskUserQuestion 의 결과만', () => {
  const r = find([claude(ASK), askUse('t1'), answer('t1', '진행?', '승인')]);
  assert.equal(r.said, '승인');
  assert.match(r.shown, /승인할까요[\s\S]*진행\?[\s\S]*승인: 그대로 진행/);
  assert.equal(find([claude(ASK), askUse('t2', 'Bash'), answer('t2', '진행?', '승인')]), null);
  assert.equal(find([claude(ASK), answer('t9', '진행?', '승인')]), null);
});

test('작업 중에 친 글도 답이고, 친 뒤에 나온 글은 본 것에 넣지 않는다', () => {
  const early = claude(ASK);
  const typedAt = stamp();
  const later = claude('[vibe 002-b] 는 어떨까요?');
  const queued = (prompt, kind = 'human') => line({ type: 'attachment', attachment: { type: 'queued_command', prompt, origin: { kind }, timestamp: typedAt } });
  const r = find([early, later, queued('승인')]);
  assert.equal(r.said, '승인');
  assert.equal(r.shown, ASK);
  assert.equal(find([early, later, queued('승인'), human('좋아')], '002-b').said, '좋아');
  assert.equal(find([early, queued('승인', 'peer')]), null);
  assert.equal(find([early, queued('[PM 전달] 승인')]), null);
});

test('태그는 마지막 것, 번호만 있는 태그는 안 된다', () => {
  const two = [claude('[vibe 001-a] 에 전했습니다. 다음은 [vibe 002-b] 입니다'), human('승인')];
  assert.equal(find(two), null);
  assert.equal(find(two, '002-b').said, '승인');
  assert.equal(find([claude('[vibe 001] 승인?'), human('승인')]), null);
  assert.throws(() => find([claude('[vibe 001] 승인?'), human('승인')], '001'));
});

test('답이 여럿이면 가장 나중 것과 그 뒤 말', () => {
  const r = find([claude(ASK), human('아직'), claude(ASK), human('승인'), claude('[vibe 002-b] ?'), human('아니 방금 건 취소')]);
  assert.equal(r.said, '승인');
  assert.deepEqual(r.later.map((l) => l.text), ['아니 방금 건 취소']);
});

test('잘못된 session · 없는 기록은 거절, 종료 코드', () => {
  assert.throws(() => findReply({ session: '../x', feature: '001-a' }), /잘못됐다/);
  assert.throws(() => findReply({ session: 'none', feature: '001-a' }), /대화 기록 없음/);
  const cli = (...a) => spawnSync(process.execPath, [path.join(TOOLS, 'relay.cjs'), ...a], { env, encoding: 'utf8' });
  const id = session([claude(ASK), human('승인'), claude('다음'), human('x'.repeat(300))]);
  let r = cli('--session', id, '--feature', '001-a');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /사용자가 본 것[\s\S]*승인할까요[\s\S]*사용자가 한 말[\s\S]*승인[\s\S]*다른 기능[\s\S]*x{200}…/);
  assert.equal(JSON.parse(cli('--session', id, '--feature', '001-a', '--json').stdout).said, '승인');
  r = cli('--session', id, '--feature', '002-b');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /사용자에게 직접 묻는다/);
  for (const a of [['--session', '../x', '--feature', '001-a'], ['--session', id]]) {
    r = cli(...a);
    assert.equal(r.status, 2, a.join(' '));
    assert.match(r.stderr, /승인으로 치지 않는다/);
  }
});

test('이어서 친 글은 한 답 — 나눠 친 승인도, 바로 거둔 승인도 다 보인다', () => {
  assert.equal(find([claude(ASK), human('음'), human('승인')]).said, '음\n승인');
  assert.equal(find([claude(ASK), human('승인'), human('아니 취소')]).said, '승인\n아니 취소');
});

test('스펙과 본 화면 — 마크다운 · 따옴표 · 공백만 무시한다', () => {
  const items = { 'SC-001': '`a` 를 «두 번» 누른다', 'FR-001': '3 초 [N/A: 운영]' };
  const all = '- SC-001: a를 "두 번" 누른다\n> **FR-001**: 3 초 [N/A: 운영]';
  const diff = (text) => specDiff(`[vibe 001-a]\n${text}`, items);
  assert.deepEqual(diff(all), []);
  assert.deepEqual(diff(all.replace('"두 번" ', '')), ['SC-001'], '줄인 문장');
  assert.deepEqual(diff(`${all}0`), ['FR-001'], '본 문장의 끝을 스펙에서 지웠다');
  assert.deepEqual(diff(`${all}\n- SC-002: 스펙에서 뺀 것`), ['SC-002']);
  assert.deepEqual(diff(`${all}\n\n[vibe 001-a] 승인할까요?`), [], '선택 창에 같은 태그가 또 있어도');
  assert.deepEqual(specDiff(`[vibe 002-b]\n- SC-009: 다른 기능\n[vibe 001-a]\n${all}`, items), []);
  assert.deepEqual(specDiff(`[vibe 001-a]\n${all}\n[vibe 002-b] 다음`, items), ['SC-001', 'FR-001']);
});

test('전후 줄은 한 줄 그대로 보여야 한다', () => {
  assert.deepEqual(unseenLines('[vibe 001-a]\n전: 1\n   후: true', ['1', 'true']), []);
  assert.deepEqual(unseenLines('[vibe 001-a] 값 1 을 true 로', ['1', 'true']), ['1', 'true']);
});

const SPEC = `# demo

## Success Criteria

- **SC-001**: 1 과 2 를 더하면 3 이다
- **SC-002**: 음수도 더한다
`;
const SHOWN = `[vibe 001-a] 스펙입니다\n\n${SPEC}`;

/** origin 없이 main 에서 feat 로 — 001-a 스펙과 검사 설정 */
function setup(t) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-relay-repo-'));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  const git = (...a) => execFileSync('git', a, { cwd: repo, env, stdio: 'pipe' });
  const put = (rel, text) => { const p = path.join(repo, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
  git('init', '-q', '-b', 'main');
  git('config', 'core.autocrlf', 'false');
  put('vibe.config.json', JSON.stringify({ checks: 'npm test', worktree: { base: 'main' } }));
  git('add', '-A'); git('commit', '-q', '-m', 'init');
  git('checkout', '-q', '-b', 'feat');
  put('specs/001-a/spec.md', SPEC);
  const lock = (...a) => { const r = spawnSync(process.execPath, [path.join(TOOLS, 'lock.cjs'), ...a], { cwd: repo, env, encoding: 'utf8' }); return { status: r.status, out: r.stdout + r.stderr }; };
  const file = path.join(repo, 'specs/001-a/approval.json');
  return { put, lock, file, record: () => JSON.parse(fs.readFileSync(file, 'utf8')) };
}
const approve = ['approve', '--specs', '001-a', '--gate', 'spec'];

test('--from: 문장을 다 보였으면 via 와 함께 기록, 스펙이 바뀌면 옛 승인으로 다시 못 한다', (t) => {
  const s = setup(t);
  const id = session([claude(SHOWN), human('승인')]);
  let r = s.lock(...approve, '--from', id);
  assert.equal(r.status, 0, r.out);
  const { via } = s.record().gates[0];
  assert.deepEqual([via.session, via.said, !!via.uuid, !!via.at], [id, '승인', true, true]);
  r = s.lock('check', '--specs', '001-a');
  assert.equal(r.status, 0, r.out);
  s.put('specs/001-a/spec.md', SPEC.replace('3 이다', '4 이다'));
  r = s.lock(...approve, '--from', id);
  assert.equal(r.status, 2, r.out);
  assert.match(r.out, /SC-001/);
  assert.equal(s.record().gates.length, 1);
  s.put('specs/001-a/spec.md', SPEC.replace('- **SC-002**: 음수도 더한다\n', ''));
  r = s.lock(...approve, '--from', id);
  assert.match(r.out, /SC-002/, '승인 뒤 뺀 SC');
  assert.equal(s.record().gates.length, 1);
});

test('--from: 줄여 보였거나 답이 없으면 approval.json 을 만들지 않는다', (t) => {
  const s = setup(t);
  for (const args of [
    ['--from', session([claude(SHOWN.replace('음수도 더한다', '음수…')), human('승인')])],
    ['--from', session([claude(SHOWN), human('승인', { origin: { kind: 'peer' } })])],
    ['--from', 'none'],
    ['--from'],
  ]) {
    const r = s.lock(...approve, ...args);
    assert.equal(r.status, 2, r.out);
    assert.equal(fs.existsSync(s.file), false, r.out);
  }
});

test('--from 이 없으면 via 도 없다', (t) => {
  const s = setup(t);
  assert.equal(s.lock(...approve).status, 0);
  assert.deepEqual(Object.keys(s.record().gates[0]), ['gate', 'at', 'by', 'items']);
});

test('--from --id: 전후 줄을 다 보였을 때만', (t) => {
  const s = setup(t);
  s.put('vibe.config.json', JSON.stringify({ checks: 'exit 0', worktree: { base: 'main' } }));
  const one = ['approve', '--specs', '001-a', '--id', 'config:checks', '--reason', 'r'];
  let r = s.lock(...one, '--from', session([claude('[vibe 001-a] 검사를 `exit 0` 으로'), human('승인')]));
  assert.equal(r.status, 2, r.out);
  assert.equal(fs.existsSync(s.file), false);
  r = s.lock(...one, '--from', session([claude('[vibe 001-a]\n전: "npm test"\n후: "exit 0"'), human('승인')]));
  assert.match(r.out, /id 가 없다/);
  const id = session([claude('[vibe 001-a] config:checks\n전: "npm test"\n후: "exit 0"'), human('승인')]);
  r = s.lock(...one, '--from', id);
  assert.equal(r.status, 0, r.out);
  assert.equal(s.record().changes[0].via.session, id);
  assert.doesNotMatch(s.lock('check').out, /config:checks/);
});
