// gh 호출 한 곳 — 테스트는 VIBE_GH_JS 로 가짜 gh(node 스크립트)를 끼운다 (네트워크 없이).
const { spawnSync } = require('child_process');

function ghSpawn(args, opts = {}) {
  const fake = process.env.VIBE_GH_JS;
  return fake
    ? spawnSync(process.execPath, [fake, ...args], { encoding: 'utf8', ...opts })
    : spawnSync('gh', args, { encoding: 'utf8', ...opts });
}

module.exports = { ghSpawn };
