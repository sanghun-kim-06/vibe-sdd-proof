const fs = require('fs');

function decode(value) {
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  return value.replace(/&(#x[\da-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (entity, key) => {
    if (key[0] !== '#') return entities[key];
    const point = key[1] === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return point <= 0x10ffff ? String.fromCodePoint(point) : entity;
  });
}

function attributes(tag) {
  return Object.fromEntries(Array.from(tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g),
    ([, name, double, single]) => [name, decode(double ?? single)]));
}

/** NUnit 3 result records. Ignore XML comments and CDATA such as captured test output. */
function readNUnit(file) {
  const xml = fs.readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  if (!/^\s*(?:<\?xml[^?]*\?>\s*)?<test-run\b[^>]*>[\s\S]*<\/test-run>\s*$/.test(xml)) {
    throw new Error('완전한 NUnit 3 test-run XML이 아닙니다');
  }
  const tags = /<(\/?)([\w:-]+)((?:[^<>"']|"[^"]*"|'[^']*')*)>/g;
  const stack = [];
  const cases = [];
  for (const [, closing, type, tag] of xml.matchAll(tags)) {
    if (closing) {
      stack.pop();
      continue;
    }

    const frame = { type, categories: [] };
    if (type === 'test-case') {
      const { fullname, name, result } = attributes(tag);
      const suites = stack.filter((parent) => parent.type === 'test-suite');
      cases.push({ label: fullname || name || '(이름 없음)', status: result || 'Unknown',
        categorySources: [...suites, frame] });
    } else if (type === 'property' && stack.at(-1)?.type === 'properties') {
      const owner = stack.at(-2);
      if (owner?.type === 'test-suite' || owner?.type === 'test-case') {
        const { name, value } = attributes(tag);
        if (name === 'Category' && value) owner.categories.push(value);
      }
    }
    if (!tag.endsWith('/')) stack.push(frame);
  }
  return cases.map(({ label, status, categorySources }) =>
    ({ label, status, categories: categorySources.flatMap((source) => source.categories) }));
}

function nunitForSc(tests, id) {
  const number = id.slice(3);
  const match = new RegExp(`(?:^|[^a-z0-9])SC[-_]?${number}(?![a-z0-9])`, 'i');
  return tests.filter(({ label, categories }) => [label, ...categories].some((text) => match.test(text)));
}

module.exports = { readNUnit, nunitForSc };
