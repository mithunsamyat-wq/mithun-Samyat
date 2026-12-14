import test from 'node:test';
import assert from 'node:assert/strict';
import { createSseFrameParser } from './sseStreamParser.ts';

test('createSseFrameParser ignores keepalive comments, handles CRLF and chunk splits, and flushes trailing EOF frames', () => {
  const parser = createSseFrameParser();

  // Keepalive comment + partial frame split across two chunks with CRLF
  const f1 = parser.push(': keepalive\r\n\r\nevent: chunk\r\ndata: {"del');
  assert.equal(f1.length, 0);

  const f2 = parser.push('ta":"Hello "}\r\n\r\nevent: chunk\ndata: {"delta":"world"}\n\n');
  assert.equal(f2.length, 2);
  assert.equal(f2[0].event, 'chunk');
  assert.equal(JSON.parse(f2[0].data).delta, 'Hello ');
  assert.equal(JSON.parse(f2[1].data).delta, 'world');

  // Final `done` event arrives without trailing double newline before stream EOF
  const f3 = parser.push('event: done\ndata: {"answer":"Hello world"}');
  assert.equal(f3.length, 0);

  const flushed = parser.flush();
  assert.equal(flushed.length, 1);
  assert.equal(flushed[0].event, 'done');
  assert.equal(JSON.parse(flushed[0].data).answer, 'Hello world');
});
