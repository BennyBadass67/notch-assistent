const test = require('node:test'); const assert = require('node:assert'); const { PS } = require('../src/media');
test('media script: balanced braces/parens and art support', () => {
  const c = (s, ch) => s.split(ch).length - 1;
  assert.equal(c(PS, '{'), c(PS, '}')); assert.equal(c(PS, '('), c(PS, ')'));
  assert.match(PS, /Thumbnail/); assert.match(PS, /AsStreamForRead/); assert.match(PS, /art=\$art/);
});
