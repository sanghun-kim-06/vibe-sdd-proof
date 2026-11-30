#!/usr/bin/env node
// <featuresDir>/*.md 의 vibe-auto-proof 블록에서 specs ↔ drive 를 찾는다.
//
//   node tools/resolve-auto-proof.cjs [--specs 010-my-feature]
//
// 블록 형식:
//   <!-- vibe-auto-proof
//   specs: 010-my-feature
//   drive: verify/drives/drive-my-feature.cjs
//   -->
const fs = require('fs');
const path = require('path');
const { loadConfig } = require('../lib/config.cjs');

function parseBlock(text) {
  const m = text.match(/<!--\s*vibe-auto-proof\s*([\s\S]*?)-->/);
  if (!m) return null;
  const specs = (m[1].match(/specs:\s*(\S+)/) || [])[1] || null;
  const drive = (m[1].match(/drive:\s*(\S+)/) || [])[1];
  return drive ? { specs, drive } : null;
}

function sameFeature(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  const na = (a.match(/^(\d+)/) || [])[1];
  const nb = (b.match(/^(\d+)/) || [])[1];
  return !!na && na === nb;
}

function resolveAutoProof(specsFilter, cfg = loadConfig()) {
  const dir = cfg.abs(cfg.featuresDir);
  if (!fs.existsSync(dir)) return [];
  const want = specsFilter ? specsFilter.replace(/\\/g, '/').replace(/^.*\//, '') : null;
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.md') || name === 'README.md') continue;
    const md = path.join(dir, name);
    const parsed = parseBlock(fs.readFileSync(md, 'utf8'));
    if (!parsed) continue;
    if (want && !sameFeature(parsed.specs, want)) continue;
    out.push({
      featureId: name.replace(/\.md$/, ''),
      featureMd: path.relative(cfg.root, md).replace(/\\/g, '/'),
      specs: parsed.specs,
      drive: parsed.drive.replace(/\\/g, '/'),
    });
  }
  return out;
}

if (require.main === module) {
  const i = process.argv.indexOf('--specs');
  process.stdout.write(JSON.stringify(resolveAutoProof(i >= 0 ? process.argv[i + 1] : null), null, 2) + '\n');
}

module.exports = { resolveAutoProof };
