#!/usr/bin/env node
// gh 와 같은 인자를 받아 원격 저장소에 맞게 실행한다. GitHub 이면 gh 그대로, Gitea 면 lib/gitea.cjs.
//
//   node tools/gh.cjs auth status
//   node tools/gh.cjs pr create --base main --head <브랜치> --title "…" --body-file <파일>
//   node tools/gh.cjs pr merge <번호> --merge
const { ghSpawn } = require('../lib/gh.cjs');

const r = ghSpawn(process.argv.slice(2), { cwd: process.cwd(), stdio: 'inherit' });
if (r.error) console.error(r.error.code === 'ENOENT' ? 'gh 를 찾을 수 없다' : r.error.message);
process.exit(r.status === null ? 1 : r.status);
