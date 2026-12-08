#!/usr/bin/env node
// 역할별 모델을 한 줄 JSON 으로. vibe-feature 가 서브에이전트를 부를 때 읽는다.
//
//   node tools/models.cjs          → {"host":"claude-code","budget":"medium","judgment":"opus","build":"sonnet","run":"haiku"}
//   node tools/models.cjs --table  → 사람용 표
const { loadConfig, resolveModels, BUDGETS } = require('../lib/config.cjs');

try {
  const cfg = loadConfig();
  const m = resolveModels(cfg);
  if (process.argv.includes('--table')) {
    console.log(`host: ${m.host} · budget: ${m.budget}`);
    console.log(`judgment  ${m.judgment}   0-0 중복 확인 · specify+clarify · plan · tasks+analyze · SC 수단 정하기 · 의미 검토`);
    console.log(`build     ${m.build}   implement · 테스트 · drive 채우기`);
    console.log(`run       ${m.run}   bootstrap · scaffold · 테스트/증거 실행 · PR`);
    if (m.host === 'claude-code') {
      console.log(`프리셋: ${Object.entries(BUDGETS).map(([k, v]) => `${k}=${v.judgment}/${v.build}/${v.run}`).join('  ')}`);
    } else {
      const av = (cfg.models && cfg.models.available) || [];
      console.log(`감지된 모델 ${av.length}개${av.length ? ': ' + av.join(', ') : (m.host === 'codex' ? ' — $vibe-sdd-proof:vibe-setup 에서 확인' : ' — /vibe-setup 에서 감지')}`);
    }
  } else {
    console.log(JSON.stringify(m));
  }
} catch (e) {
  console.error(String(e.message || e));
  process.exit(1);
}
