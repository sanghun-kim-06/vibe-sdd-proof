#!/usr/bin/env node
// 워커 설정을 한 줄 JSON 으로. 공유 설정과 개인 설정(vibe.config.local.json)을 합친 값이다.
//
//   node tools/workers.cjs  → {"enabled":false,"mode":"worktree","model":"sonnet","localFile":null}
const { loadConfig } = require('../lib/config.cjs');

try {
  const cfg = loadConfig();
  console.log(JSON.stringify({ ...cfg.workers, localFile: cfg.localFile }));
} catch (e) {
  console.error(String(e.message || e));
  process.exit(1);
}
