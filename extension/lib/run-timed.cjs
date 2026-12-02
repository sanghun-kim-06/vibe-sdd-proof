#!/usr/bin/env node
// 셸 명령을 제한 시간 안에 돌리고, 넘으면 자식 프로세스 트리까지 죽인다.
// spawnSync 의 timeout 은 셸(cmd.exe · sh)만 죽이고 그 아래 pytest 같은 손자는 남겨 둔다 —
// 남은 프로세스가 DB 잠금을 쥐고 있으면 다음 실행도 막힌다.
//
//   node lib/run-timed.cjs <초> <명령>      exit = 명령의 exit, 시간 초과면 124
const { spawn, spawnSync } = require('child_process');

const TIMEOUT_EXIT = 124;

/** 동기 호출용: 이 파일을 별도 node 로 띄워 기다린다 */
function runTimedSync(command, { timeoutSec, cwd, env, stdio = 'inherit' } = {}) {
  const r = spawnSync(process.execPath, [__filename, String(timeoutSec), command], { cwd, env, stdio });
  return { status: r.status, timedOut: r.status === TIMEOUT_EXIT };
}

if (require.main === module) {
  const sec = Number(process.argv[2]);
  const command = process.argv.slice(3).join(' ');
  const win = process.platform === 'win32';
  const child = spawn(command, { shell: true, stdio: 'inherit', detached: !win });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    if (win) spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)], { stdio: 'ignore' });
    else {
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {
        child.kill('SIGKILL');
      }
    }
  }, sec * 1000);
  child.on('exit', (code) => {
    clearTimeout(timer);
    process.exit(timedOut ? TIMEOUT_EXIT : (code === null ? 1 : code));
  });
}

module.exports = { runTimedSync, TIMEOUT_EXIT };
