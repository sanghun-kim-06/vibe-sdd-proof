// 봉인 규칙 — «증명한 커밋 뒤에 바뀌어도 되는 파일» 을 한 곳에서 정한다.
// publish-report(댓글 올리기 전) 와 verify-seal(PR 검사) 이 같은 목록 · 같은 비교를 쓴다.
const { spawnSync } = require('child_process');

// 파일 경로 그대로, 또는 `/` 로 끝나면 그 폴더 아래 전부.
const DEFAULT_ALLOW = ['specs/INDEX.md'];

function pathAllowed(file, allow = DEFAULT_ALLOW) {
  return allow.some((a) => (a.endsWith('/') ? file.startsWith(a) : file === a));
}

/** a..b 사이에 바뀐 파일. 비교 못 하면 null (모르는 커밋 · 얕은 체크아웃) */
function changedBetween(cwd, a, b) {
  const r = spawnSync('git', ['diff', '--name-only', `${a}..${b}`], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout.split('\n').filter(Boolean) : null;
}

/** 허용 경로 밖에서 바뀐 파일들. 비교 못 하면 null */
function changedOutside(cwd, sealed, head, allow = DEFAULT_ALLOW) {
  const files = changedBetween(cwd, sealed, head);
  return files ? { all: files, outside: files.filter((f) => !pathAllowed(f, allow)) } : null;
}

module.exports = { DEFAULT_ALLOW, pathAllowed, changedBetween, changedOutside };
