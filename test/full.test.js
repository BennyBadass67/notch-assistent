const test = require('node:test'); const assert = require('node:assert'); const { parse } = require('../src/commands');
test('fullskjerm-kommando', () => { for (const t of ['fullskjerm', 'åpne fullskjerm', 'låseskjerm']) assert.equal(parse(t).type, 'full'); });
