'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path'), os = require('os');
const notes = require('../src/notes');

test('notes: empty before init and when file is missing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notch-notes-'));
  notes.init(dir);
  assert.strictEqual(notes.get(), '');
});

test('notes: roundtrip keeps unicode and newlines', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notch-notes-'));
  notes.init(dir);
  const t = 'Handleliste:\n- melk\n- brød\nHusk æøå!';
  assert.strictEqual(notes.set(t), true);
  assert.strictEqual(notes.get(), t);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'notes.txt'), 'utf8'), t);
});

test('notes: overwrite and clear', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notch-notes-'));
  notes.init(dir);
  notes.set('første');
  notes.set('andre');
  assert.strictEqual(notes.get(), 'andre');
  notes.set('');
  assert.strictEqual(notes.get(), '');
});

test('notes: null becomes empty string', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notch-notes-'));
  notes.init(dir);
  notes.set(null);
  assert.strictEqual(notes.get(), '');
});

test('notes does not turn a file read failure into an empty note', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notch-notes-'));
  fs.mkdirSync(path.join(dir, 'notes.txt'));
  notes.init(dir);
  assert.throws(() => notes.get());
  assert.equal(notes.set('not saved'), false);
  assert.deepEqual(fs.readdirSync(dir), ['notes.txt']);
});
