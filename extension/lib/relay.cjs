// PM 대화 기록(jsonl)에서 «사용자가 무엇을 보고, 뭐라고 직접 답했는지» 원문을 찾는다.
// 승인인지의 판단은 하지 않는다 — 부른 대화가 한다.
// 일부러 속이는 것은 막지 못한다 (기록 파일은 고칠 수 있다).
const fs = require('fs');
const os = require('os');
const path = require('path');

// 다른 에이전트 · 터미널이 넣은 글, 슬래시 명령, 중단 표시는 사람의 답이 아니다
const NOT_REPLY = /^(<hc |\[PM 전달\]|<command-message>|<command-name>|\[Request interrupted)/;

function configDirs() {
  const home = os.homedir();
  const extra = fs.readdirSync(home).filter((n) => n.startsWith('.claude-')).map((n) => path.join(home, n));
  return [...new Set([process.env.CLAUDE_CONFIG_DIR, path.join(home, '.claude'), ...extra].filter(Boolean))];
}

/** 같은 세션 파일이 여러 곳이면 가장 최근에 쓴 것 */
function transcript(session) {
  if (!/^[\w-]+$/.test(String(session))) throw new Error(`session 값이 잘못됐다: ${session}`);
  const found = [];
  for (const dir of configDirs()) {
    const projects = path.join(dir, 'projects');
    let names = [];
    try { names = fs.readdirSync(projects); } catch {}
    for (const n of names) {
      const file = path.join(projects, n, `${session}.jsonl`);
      if (fs.existsSync(file)) found.push({ file, at: fs.statSync(file).mtimeMs });
    }
  }
  if (!found.length) throw new Error(`대화 기록 없음: ${session}`);
  return found.sort((a, b) => b.at - a.at)[0].file;
}

const blocks = (content) => (typeof content === 'string' ? [{ type: 'text', text: content }] : Array.isArray(content) ? content : []);
const textOf = (content) => blocks(content).filter((b) => b && b.type === 'text').map((b) => b.text).join('\n');

function typed(text) {
  const bare = text.trim().replace(/^(<pasted_content\b[^>]*>\s*)+/, '');
  return text.trim() && !NOT_REPLY.test(bare) ? text : null;
}

/** 줄 하나가 사람의 답이면 { said, extra, at } — extra 는 선택 창의 질문과 선택지 */
function replyOf(o, asked) {
  if (o.isMeta || o.isSidechain || o.isCompactSummary) return null;
  // 작업 중에 친 글은 user 줄 없이 첨부로만 남는다. 시각은 친 때다
  const q = o.type === 'attachment' && o.attachment;
  if (q) {
    if (q.type !== 'queued_command' || q.isMeta || !q.origin || q.origin.kind !== 'human') return null;
    const said = typed(textOf(q.prompt));
    return said && { said, extra: [], at: q.timestamp || o.timestamp };
  }
  if (o.type !== 'user' || !o.message) return null;
  if (o.origin) {
    const said = o.origin.kind === 'human' ? typed(textOf(o.message.content)) : null;
    return said && { said, extra: [], at: o.timestamp };
  }
  const r = o.toolUseResult;
  if (!r || !r.answers || !Array.isArray(r.questions)) return null;
  if (!blocks(o.message.content).some((b) => b.type === 'tool_result' && asked.has(b.tool_use_id))) return null;
  const answered = r.questions.filter((x) => r.answers[x.question]);
  if (!answered.length) return null;
  const said = answered.length === 1 ? String(r.answers[answered[0].question]) : answered.map((x) => `${x.question} → ${r.answers[x.question]}`).join('\n');
  const extra = r.questions.flatMap((x) => [x.header, x.question, ...(x.options || []).map((p) => `- ${p.label}: ${p.description || ''}`)]).filter(Boolean);
  return { said, extra, at: o.timestamp };
}

/** 사람의 답 전부. shown = 앞 답 뒤로 이 답을 하기까지 Claude 가 보인 글 */
function replies(file) {
  const out = [];
  const asked = new Set();
  let seen = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    if (!o) continue;
    if (o.type === 'assistant' && !o.isSidechain && o.message) {
      for (const b of blocks(o.message.content)) {
        if (b.type === 'text') seen.push({ text: b.text, at: o.timestamp });
        if (b.type === 'tool_use' && b.name === 'AskUserQuestion') asked.add(b.id);
      }
      continue;
    }
    const r = replyOf(o, asked);
    if (!r) continue;
    const late = (s) => s.at > r.at; // 치기 시작한 뒤에 나온 글은 보고 답한 것이 아니다
    const shown = [...seen.filter((s) => !late(s)).map((s) => s.text), ...r.extra].join('\n\n');
    seen = seen.filter(late);
    const prev = out[out.length - 1];
    if (!shown && prev) { // 이어서 친 글은 한 답이다 («음» 다음 «승인», «승인» 다음 «아니 취소»)
      Object.assign(prev, { said: `${prev.said}\n${r.said}`, at: r.at, uuid: o.uuid });
      continue;
    }
    out.push({ said: r.said, shown, at: r.at, uuid: o.uuid });
  }
  return out;
}

const tags = (text) => [...text.matchAll(/\[vibe ([^\]\s]+)\]/g)];
const lastTag = (text) => (tags(text).pop() || [])[1];

/** 그 기능에 대한 가장 나중 답 { said, shown, at, uuid, later } 또는 null */
function findReply({ session, feature }) {
  if (!feature || /^\d+$/.test(feature)) throw new Error(`feature 는 스펙 폴더 이름 전체여야 한다: ${feature}`);
  const all = replies(transcript(session));
  for (let i = all.length - 1; i >= 0; i--) {
    if (lastTag(all[i].shown) !== feature) continue;
    return { ...all[i], later: all.slice(i + 1).map((r) => ({ at: r.at, text: r.said })) };
  }
  return null;
}

const bare = (s) => String(s).replace(/[*_`#>«»“”‘’"'\s]/g, '');

/** 마지막 기능의 글 — 앞에는 다른 기능 이야기가 있을 수 있다. 같은 태그가 이어지면(관문 글, 선택 창) 처음 것부터 */
function cardLines(shown) {
  const all = tags(shown);
  const other = all.map((m) => m[1] !== lastTag(shown)).lastIndexOf(true);
  return (all.length ? shown.slice(all[other + 1].index) : shown).split(/\r?\n/);
}

/** 스펙과 사용자가 본 화면이 다른 번호. 문장을 줄였거나, 뺐거나, 스펙에 없는 것을 보였으면 다르다 */
function specDiff(shown, items) {
  const seen = {};
  for (const l of cardLines(shown)) {
    const m = l.match(/^[\s\-*+|>#`_]*((?:SC|FR)-\d+[a-z]?)[*_`\s]*[:|]?(.*)$/i);
    if (m) (seen[m[1].toUpperCase()] ||= []).push(bare(m[2]).replace(/\|$/, ''));
  }
  const want = Object.fromEntries(Object.entries(items).map(([id, text]) => [id.toUpperCase(), bare(text)]));
  return [...new Set([...Object.keys(want), ...Object.keys(seen)])].filter((id) => !want[id] || !(seen[id] || []).includes(want[id]));
}

/** 바뀐 항목의 전후 줄 중 화면에 한 줄 그대로 없는 것 */
function unseenLines(shown, lines) {
  const seen = new Set(cardLines(shown).map((l) => bare(l.replace(/^[\s\-*+|>]*(?:(?:전|후)\s*:)?/, ''))));
  return lines.filter((l) => !seen.has(bare(l)));
}

module.exports = { findReply, specDiff, unseenLines };
