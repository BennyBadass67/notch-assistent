const test = require('node:test'); const assert = require('node:assert'); const { PS, Media } = require('../src/media');
test('media script: balanced braces/parens and art support', () => {
  const c = (s, ch) => s.split(ch).length - 1;
  assert.equal(c(PS, '{'), c(PS, '}')); assert.equal(c(PS, '('), c(PS, ')'));
  assert.match(PS, /Thumbnail/); assert.match(PS, /AsStreamForRead/); assert.match(PS, /art=\$art/);
});
test('media script: source preference support', () => {
  assert.match(PS, /\$pref='auto'/);
  assert.match(PS, /GetSessions/);
  assert.match(PS, /-match \$pref/);
});
test('media class: source validation and setSource', () => {
  const m = new Media({ onChange: () => {}, source: 'spotify' });
  assert.equal(m.source, 'spotify');
  const m2 = new Media({ onChange: () => {}, source: 'bogus' });
  assert.equal(m2.source, 'auto');
  m.setSource('windows'); assert.equal(m.source, 'windows');
  m.setSource('bogus'); assert.equal(m.source, 'auto');
});
