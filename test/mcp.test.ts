/** MCP 服务：真的起一个进程，按协议说话。 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { test } from 'node:test';

test('握手、列工具、检查、提问、翻译', async () => {
  const child = spawn(process.execPath, ['src/cli/main.ts', 'mcp'], { stdio: ['pipe', 'pipe', 'inherit'] });
  const waiting = new Map<number, (m: any) => void>();
  createInterface({ input: child.stdout }).on('line', (l) => {
    const m = JSON.parse(l);
    waiting.get(m.id)?.(m);
  });
  let id = 0;
  const call = (method: string, params: object): Promise<any> => new Promise((ok, no) => {
    const n = ++id;
    const timer = setTimeout(() => no(new Error(`${method} 没有回应`)), 15000);
    waiting.set(n, (m) => {
      clearTimeout(timer);
      if (m.error) no(new Error(JSON.stringify(m.error)));
      else ok(m.result);
    });
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: n, method, params })}\n`);
  });
  const use = async (name: string, args: object) => {
    const r = await call('tools/call', { name, arguments: args });
    return { text: r.content[0].text as string, isError: !!r.isError };
  };
  try {
    const hello = await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } });
    assert.equal(hello.serverInfo.name, 'tractatus');
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
    const { tools } = await call('tools/list', {});
    assert.deepEqual(tools.map((t: { name: string }) => t.name).sort(), ['ask', 'check', 'guide', 'say']);

    const text = 'An order is a kind of thing. An order can be late. An order can be refundable. You can refund an order.\nEvery order that is late is refundable.\nIf an order is refundable, then refund the order.\nO1 is an order. O1 is late.';
    const ok = JSON.parse((await use('check', { text })).text);
    assert.equal(ok.ok, true);
    assert.deepEqual(ok.todo, [{ do: 'Refund O1.', because: '6' }]);
    const bad = JSON.parse((await use('check', { text: `${text}\nNo order is refundable.` })).text);
    assert.equal(bad.ok, false);
    assert.equal(bad.conflicts.length, 1);

    assert.match((await use('ask', { text, question: 'Which orders are late?' })).text, /O1/);
    assert.match((await use('say', { text, in: 'zh' })).text, /如果某 order 是 refundable 的，则 refund 该 order。/);
    assert.match((await use('guide', {})).text, /The language in one page/);
    assert.equal((await use('say', { text: 'Nonsense here.', in: 'zh' })).isError, true);
  } finally {
    child.kill();
  }
});
