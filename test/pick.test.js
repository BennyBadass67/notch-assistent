const test = require('node:test'); const assert = require('node:assert'); const T = require('../src/tools');
test('pick', () => { assert.deepEqual(T.parseTool('velg mellom pizza eller taco').opts, ['pizza', 'taco']); assert.deepEqual(T.parseTool('velg pizza, taco eller sushi').opts, ['pizza', 'taco', 'sushi']); assert.equal(T.parseTool('velg pizza'), null); });
