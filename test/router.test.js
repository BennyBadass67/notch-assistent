const test = require('node:test'); const assert = require('node:assert'); const { classify } = require('../src/ai');
test('router: easy vs hard', () => {
  assert.equal(classify('åpne chrome'), 'easy'); assert.equal(classify('hei'), 'easy'); assert.equal(classify('hvem er statsministeren'), 'hard'); assert.equal(classify('åpne spotify'), 'easy');
  assert.equal(classify('forklar hvordan fotosyntese fungerer'), 'hard'); assert.equal(classify('hva er forskjellen på en virus og en bakterie?'), 'hard');
  assert.equal(classify('skriv en kort tekst om andre verdenskrig til norsklekse'), 'hard');
});
