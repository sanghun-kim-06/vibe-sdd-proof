// 증거 공용 — 스크린샷 · aria · result.json(SC 표) · index.html 갤러리
//
//   const ev = createEvidence(resolveOut({ featureId }));
//   const { file } = await ev.shot(page, '03-saved', '저장 후');
//   ev.check({ sc: 'SC-001', via: 'screen', name: '…', ok: true, shots: [file] });
//   ev.check({ sc: 'SC-002', via: 'test',   name: '…', ok: true, testName: 'SC-002 …' });
const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');
const { loadConfig } = require('../lib/config.cjs');

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * 프로젝트에 설치된 playwright 의 chromium 을 돌려준다 (플러그인은 playwright 를 싣지 않는다).
 * launch 는 채널이 정해지지 않았고 Playwright 내장 브라우저가 없으면 설치된 chrome → msedge 로 스스로 바꿔 띄운다.
 * (교정: 채널 설정이 빠지면 판정이 «Executable doesn't exist» 로 실패하던 것을 없앰)
 */
function loadChromium(cfg = loadConfig()) {
  const chromium = findChromium(cfg);
  return {
    async launch(opts = {}) {
      try {
        return await chromium.launch(opts);
      } catch (e) {
        if (opts.channel || !/Executable doesn't exist/i.test(String(e && e.message))) throw e;
        for (const channel of ['chrome', 'msedge']) {
          try {
            const b = await chromium.launch({ ...opts, channel });
            console.log(`브라우저: 내장 chromium 이 없어 설치된 ${channel} 로 띄움 (고정하려면 vibe.config.json playwright.channel)`);
            return b;
          } catch {
            /* next */
          }
        }
        throw new Error('브라우저 없음 — `npx playwright install chromium` 또는 Chrome/Edge 설치 후 vibe.config.json playwright.channel');
      }
    },
  };
}

function findChromium(cfg) {
  const bases = [
    ...cfg.playwright.modulePaths.map((p) => cfg.abs(p)),
    cfg.root,
    path.join(cfg.root, 'web'),
    path.join(cfg.root, 'frontend'),
  ];
  for (const base of bases) {
    for (const mod of ['playwright', '@playwright/test']) {
      try {
        return createRequire(path.join(base, 'package.json'))(mod).chromium;
      } catch {
        /* next */
      }
    }
  }
  throw new Error('playwright 를 찾을 수 없다 — 프로젝트에 `npm i -D playwright` 후 `npx playwright install chromium`');
}

function launchOpts(cfg = loadConfig()) {
  const channel = process.env.PW_CHANNEL || cfg.playwright.channel;
  return channel ? { channel } : {};
}

function contextOpts(cfg = loadConfig()) {
  const o = { viewport: { width: 1280, height: 800 } };
  if (cfg.playwright.locale) o.locale = cfg.playwright.locale;
  return o;
}

/** VERIFY_OUT 가 있으면 그곳, 아니면 <evidenceDir>/<RUN_ID>/<featureId> */
function resolveOut({ featureId }, cfg = loadConfig()) {
  const runId = process.env.RUN_ID || new Date().toISOString().replace(/[:.]/g, '-');
  process.env.RUN_ID = runId;
  const out = process.env.VERIFY_OUT
    ? path.resolve(process.env.VERIFY_OUT)
    : path.join(cfg.abs(cfg.evidenceDir), runId, featureId);
  fs.mkdirSync(out, { recursive: true });
  return out;
}

function normalizeCheck(o) {
  return {
    name: o.name || o.sc || '(unnamed)',
    ok: o.todo ? false : !!o.ok,
    sc: o.sc || null,
    via: o.via || null,
    evidence: o.evidence,
    shots: Array.isArray(o.shots) ? o.shots.filter((s) => typeof s === 'string' && s) : [],
    testName: o.testName || null,
    testReport: o.testReport || null,
    ...(o.testRunner ? { testRunner: o.testRunner } : {}),
    todo: !!o.todo,
  };
}

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const PNG_CRC_TABLE = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) {
    value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  }
  return value;
});

function hasCompletePngChunks(data) {
  if (!data.subarray(0, 8).equals(PNG_SIGNATURE)) return false;
  let hasHeader = false;
  let imageBytes = 0;
  for (let offset = 8; offset + 12 <= data.length;) {
    const size = data.readUInt32BE(offset);
    const chunkEnd = offset + 8 + size;
    if (chunkEnd + 4 > data.length) return false;

    let crc = 0xffffffff;
    for (let i = offset + 4; i < chunkEnd; i++) {
      crc = PNG_CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
    }
    if ((~crc >>> 0) !== data.readUInt32BE(chunkEnd)) return false;

    const type = data.toString('ascii', offset + 4, offset + 8);
    if (!hasHeader) {
      if (type !== 'IHDR' || size !== 13 || !data.readUInt32BE(offset + 8) || !data.readUInt32BE(offset + 12)) return false;
      hasHeader = true;
    } else if (type === 'IHDR') {
      return false;
    }
    if (type === 'IDAT') imageBytes += size;
    if (type === 'IEND') return size === 0 && imageBytes > 0 && chunkEnd + 4 === data.length;
    offset = chunkEnd + 4;
  }
  return false;
}

function createEvidence(outDir) {
  const shots = [];
  const checks = [];

  function check(opts) {
    const c = normalizeCheck(opts);
    checks.push(c);
    console.log(`${c.ok ? 'PASS' : 'FAIL'} ${c.sc ? c.sc + ' ' : ''}${c.name}`);
    return c;
  }

  async function shot(page, id, title) {
    const file = `${id}.png`;
    const ariaFile = `${id}.aria.txt`;
    await page.screenshot({ path: path.join(outDir, file), fullPage: true });
    try {
      fs.writeFileSync(path.join(outDir, ariaFile), await page.locator('body').ariaSnapshot(), 'utf8');
    } catch (e) {
      fs.writeFileSync(path.join(outDir, ariaFile), `ariaSnapshot 실패: ${e}`, 'utf8');
    }
    shots.push({ id, title, file, ariaFile });
    return { file, ariaFile };
  }

  function importPng(source, id, title) {
    const data = fs.readFileSync(source);
    if (!hasCompletePngChunks(data)) {
      throw new Error('PNG 파일을 읽을 수 없습니다');
    }
    const file = `${id}.png`;
    fs.writeFileSync(path.join(outDir, file), data);
    shots.push({ id, title, file });
    return { file };
  }

  function evidenceText(c) {
    const bits = [];
    if (c.shots.length) bits.push(c.shots.join(', '));
    if (c.testName) bits.push(`test: ${c.testName}`);
    if (typeof c.evidence === 'string' && c.evidence !== 'TODO') bits.push(c.evidence);
    else if (c.evidence != null && typeof c.evidence !== 'string') bits.push(JSON.stringify(c.evidence));
    return bits.join(' · ');
  }

  /** SC 마다 한 줄: { sc, body, via, result: ok|fail|na, evidence } */
  function scSummary(specScList = []) {
    return specScList.map((sc) => {
      const related = checks.filter((c) => c.sc === sc.id);
      if (sc.na) return { sc: sc.id, body: sc.body, via: 'na', result: 'na', evidence: sc.naReason };
      if (!related.length) return { sc: sc.id, body: sc.body, via: '—', result: 'fail', evidence: '증명 없음' };
      return {
        sc: sc.id,
        body: sc.body,
        via: [...new Set(related.map((c) => c.via))].join('+'),
        result: related.every((c) => c.ok) ? 'ok' : 'fail',
        evidence: related.map(evidenceText).filter(Boolean).join(' / '),
      };
    });
  }

  function writeGallery({ title, summaryLines = [], ok, specScList }) {
    const rows = scSummary(specScList);
    const count = (r) => rows.filter((x) => x.result === r).length;
    const scTable = `<table class="sc">
  <thead><tr><th>SC</th><th>문장</th><th>수단</th><th>결과</th><th>근거</th></tr></thead>
  <tbody>
${rows.map((r) => `    <tr class="${r.result}"><td>${escapeHtml(r.sc)}</td><td>${escapeHtml(r.body)}</td><td>${escapeHtml(r.via)}</td><td>${escapeHtml(r.result)}</td><td>${escapeHtml(r.evidence || '')}</td></tr>`).join('\n')}
  </tbody>
</table>
<p class="meta">OK ${count('ok')} · FAIL ${count('fail')} · N/A ${count('na')}
의미 검토: 근거가 SC 문장을 재는지 줄마다 확인.</p>`;
    const gallery = shots.map((s) => `
  <section>
    <h3>${escapeHtml(s.id)} · ${escapeHtml(s.title)}</h3>
    <p class="file">${escapeHtml(s.file)}${s.ariaFile ? ' · ' + escapeHtml(s.ariaFile) : ''}</p>
    <img src="${escapeHtml(s.file)}" alt="${escapeHtml(s.title)}" />
  </section>`).join('\n');
    const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title || 'evidence')}</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 24px; background: #0e1216; color: #e9eef3; }
  .meta { color: #9aa7b5; font-size: 14px; white-space: pre-wrap; }
  .ok { color: #6ee7a8; } .bad { color: #f87171; }
  table.sc { border-collapse: collapse; width: 100%; margin: 12px 0; font-size: 14px; }
  table.sc th, table.sc td { border: 1px solid #2a3340; padding: 8px 10px; text-align: left; vertical-align: top; }
  table.sc th { background: #1a222c; }
  tr.ok td:nth-child(4) { color: #6ee7a8; } tr.fail td:nth-child(4) { color: #f87171; } tr.na td:nth-child(4) { color: #9aa7b5; }
  section { margin: 24px 0; padding-bottom: 20px; border-bottom: 1px solid #2a3340; }
  .file { color: #9aa7b5; font-size: 12px; }
  img { max-width: 100%; border: 1px solid #2a3340; border-radius: 8px; }
</style>
</head>
<body>
<h1>${escapeHtml(title || 'evidence')}</h1>
<div class="meta">${summaryLines.map(escapeHtml).join('\n')}
결과: <span class="${ok ? 'ok' : 'bad'}">${ok ? 'PASS' : 'FAIL'}</span></div>
<h2>Success Criteria</h2>
${scTable}
<h2>화면 단계</h2>
${gallery || '<p class="meta">캡처 없음</p>'}
</body>
</html>`;
    const p = path.join(outDir, 'index.html');
    fs.writeFileSync(p, html, 'utf8');
    console.log(`리포트: ${p}`);
    return p;
  }

  function writeResult(payload) {
    const { specScList = [], ...rest } = payload;
    const sc = scSummary(specScList);
    const body = {
      ...rest,
      ok: rest.ok !== undefined ? rest.ok : sc.every((r) => r.result !== 'fail'),
      sc,
      checks,
      shots,
    };
    const p = path.join(outDir, 'result.json');
    fs.writeFileSync(p, JSON.stringify(body, null, 2), 'utf8');
    return p;
  }

  return { outDir, shots, checks, check, shot, importPng, scSummary, writeGallery, writeResult };
}

module.exports = { escapeHtml, loadChromium, launchOpts, contextOpts, resolveOut, createEvidence, normalizeCheck };
