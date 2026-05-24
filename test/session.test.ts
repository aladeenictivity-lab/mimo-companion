// node_test runner — quick smoke tests, no DI heroics
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { SessionLogger } from '../src/session.js';

test('SessionLogger writes and persists a record', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'mimo-'));
  try {
    const sess = new SessionLogger({
      sessionDir: dir,
      workspace: dir,
      command: 'test',
      model: 'mimo-v2.5-pro',
    });
    sess.push({ role: 'user', content: 'hi' });
    sess.addUsage({ prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 });
    sess.end();

    const reloaded = SessionLogger.load(sess.path);
    assert.equal(reloaded.command, 'test');
    assert.equal(reloaded.messages.length, 1);
    assert.equal(reloaded.usage.total_tokens, 8);
    assert.ok(reloaded.endedAt);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('SessionLogger.addUsage(undefined) is a no-op', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'mimo-'));
  try {
    const sess = new SessionLogger({
      sessionDir: dir,
      workspace: dir,
      command: 'test',
      model: 'mimo-v2.5-pro',
    });
    sess.addUsage(undefined);
    const r = SessionLogger.load(sess.path);
    assert.equal(r.usage.total_tokens, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
