#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');

function install(project) {
  const sourceRoot = path.join(__dirname, '..', 'skills');
  const targetRoot = path.join(fs.realpathSync(project), '.agents', 'skills');
  const skillNames = ['vibe-setup', 'vibe-doctor', 'vibe-feature', 'vibe-research'];
  const pending = [];

  for (const name of skillNames) {
    const source = fs.realpathSync(path.join(sourceRoot, name));
    const target = path.join(targetRoot, name);
    if (!fs.statSync(path.join(source, 'SKILL.md')).isFile()) {
      throw new Error(`스킬 파일을 읽을 수 없습니다: ${source}`);
    }

    const entry = fs.lstatSync(target, { throwIfNoEntry: false });
    if (!entry) {
      pending.push({ source, target });
      continue;
    }

    if (!entry.isSymbolicLink() || fs.realpathSync(target) !== source) {
      throw new Error(`다른 스킬이 이미 있습니다: ${target}`);
    }
  }

  fs.mkdirSync(targetRoot, { recursive: true });
  for (const { source, target } of pending) {
    fs.symlinkSync(source, target, process.platform === 'win32' ? 'junction' : 'dir');
  }

  console.log(`Codex 스킬 4개 연결 완료: ${targetRoot}`);
  console.log('프로젝트에서 Codex를 열고 $vibe-sdd-proof:vibe-setup을 실행하세요.');
}

try {
  const [project, ...extra] = process.argv.slice(2);
  if (!project || extra.length || project === '--help') {
    console.log('사용법: node install/codex.cjs <프로젝트 폴더>');
    process.exitCode = project === '--help' && !extra.length ? 0 : 1;
  } else {
    install(project);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
