import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { createMcpStdioServer } from '../addons/server/fried-tools.js';

// FriedJS createMcpStdioServer, local mode (tools run in-process; no tool server URL).
// Came from Orchestra's copy (its docs/friedjs-upstream/0002), where it was made first.
function serve(tools) {
  const stdin = new PassThrough(), stdout = new PassThrough();
  createMcpStdioServer({ tools, stdin, stdout, serverInfo: { name: 't', version: '0' } });
  const lines = [];
  stdout.on('data', (c) => lines.push(...String(c).split('\n').filter(Boolean).map((l) => JSON.parse(l))));
  const call = (msg) => new Promise((resolve) => {
    stdin.write(JSON.stringify(msg) + '\n');
    const t = setInterval(() => { const r = lines.find((l) => l.id === msg.id); if (r) { clearInterval(t); resolve(r); } }, 5);
  });
  return call;
}

test('local tools are listed without their run function, and need no url', async () => {
  const call = serve([{ name: 'echo', description: 'd', inputSchema: { type: 'object' }, run: (a) => a.x }]);
  const r = await call({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  assert.deepEqual(r.result.tools, [{ name: 'echo', description: 'd', inputSchema: { type: 'object' } }]);
});

test('a call returns a string, a {text,isError}, a value as JSON, or the error thrown', async () => {
  const call = serve([
    { name: 's', run: () => 'hello' },
    { name: 'e', run: () => ({ text: 'no', isError: true }) },
    { name: 'v', run: () => ({ n: 1 }) },
    { name: 'x', run: () => { throw new Error('boom'); } },
  ]);
  assert.deepEqual((await call({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 's' } })).result, { content: [{ type: 'text', text: 'hello' }] });
  assert.equal((await call({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'e' } })).result.isError, true);
  assert.match((await call({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'v' } })).result.content[0].text, /"n": 1/);
  assert.equal((await call({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'x' } })).result.content[0].text, 'boom');
  assert.equal((await call({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'nope' } })).result.isError, true);
});

test('without tools a url is still required', () => {
  assert.throws(() => createMcpStdioServer({}), /url is required/);
  assert.throws(() => createMcpStdioServer({ tools: 'x' }), /tools must be an array/);
});
