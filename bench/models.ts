/**
 * 实验用的模型。命令行工具走本机已登录的账号，接口走环境变量里的密钥；这里不读也不写任何密钥文件。
 *   DEEPSEEK_API_KEY   DeepSeek 官方接口
 *   SOCLAAS_API_KEY    任何兼容 OpenAI 的接口，配 SOCLAAS_BASE_URL
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface Model {
  name: string;
  maker: string;
  ask(prompt: string): Promise<Reply>;
}
export interface Reply {
  text: string;
  /** 写了多少 token，连同没有露面的思考。命令行工具不报这个数。 */
  tokens?: number;
}

const PLAIN = 'You answer exactly what is asked, in the format asked for, and nothing else.';

/** 在一个空目录里跑命令，提示词走标准输入：不带进本机的任何项目设定。 */
function cli(command: string, args: (dir: string) => string[], input: string, read?: (dir: string) => string, shell = true): Promise<Reply> {
  const dir = mkdtempSync(join(tmpdir(), 'bench-'));
  return new Promise((ok, no) => {
    const quote = (s: string) => (/^[\w./:=-]+$/.test(s) ? s : `"${s.replace(/"/g, '\\"')}"`);
    // npm 装的命令在 Windows 上是 .cmd，要经过 shell；提示词当参数传时不能经过它
    const child = shell
      ? spawn([command, ...args(dir).map(quote)].join(' '), { cwd: dir, shell: true, stdio: ['pipe', 'pipe', 'pipe'], timeout: 300_000 })
      : spawn(command, args(dir), { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'], timeout: 300_000 });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', no);
    child.on('close', (code) => {
      try {
        if (code !== 0) return no(new Error(`${command} exited ${code}: ${err.slice(-300)} ${out.slice(-300)}`));
        ok({ text: read ? read(dir) : out });
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
    child.stdin.end(input);
  });
}

async function chat(base: string, key: string | undefined, model: string, prompt: string): Promise<Reply> {
  if (!key) throw new Error(`no key for ${model}`);
  const r = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, messages: [{ role: 'system', content: PLAIN }, { role: 'user', content: prompt }], max_tokens: 48000 }),
    signal: AbortSignal.timeout(900_000),
  });
  if (!r.ok) throw new Error(`${model}: ${r.status} ${(await r.text()).slice(0, 300)}`);
  const j = (await r.json()) as { choices: { message: { content: string | null } }[]; usage?: { completion_tokens?: number } };
  const text = j.choices[0].message.content;
  if (!text) throw new Error(`${model}: an empty reply`);
  return { text, tokens: j.usage?.completion_tokens };
}

const claude = (id: string, name: string): Model => ({
  name, maker: 'Anthropic',
  ask: (p) => cli('claude', () => ['-p', '--model', id, '--system-prompt', PLAIN, '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--no-session-persistence', '--disable-slash-commands'], p),
});

const ALL: Model[] = [
  claude('claude-haiku-5-5', 'Claude Haiku 5.5'),
  claude('claude-sonnet-5-6', 'Claude Sonnet 5.6'),
  {
    name: 'GPT (Codex)', maker: 'OpenAI',
    ask: (p) => cli('codex', (dir) => ['exec', '--skip-git-repo-check', '--ephemeral', '-s', 'read-only', '-C', dir, '-o', join(dir, 'last.txt'), '-'], `${PLAIN}\n\n${p}`, (dir) => readFileSync(join(dir, 'last.txt'), 'utf8')),
  },
  { name: 'Gemini 4 Neon', maker: 'Google', ask: (p) => cli('agy', () => ['--model', 'gemini-4-neon-high', '--disable-slash-commands', '-p', `${PLAIN}\n\n${p}`], '', undefined, false) },
  { name: 'DeepSeek Flash', maker: 'DeepSeek', ask: (p) => chat('https://api.deepseek.com', process.env.DEEPSEEK_API_KEY, 'deepseek-flash', p) },
  { name: 'DeepSeek V4 Pro', maker: 'DeepSeek', ask: (p) => chat('https://api.deepseek.com', process.env.DEEPSEEK_API_KEY, 'deepseek-v4-pro', p) },
  { name: 'Qwen4 35B', maker: 'Alibaba', ask: (p) => chat(process.env.SOCLAAS_BASE_URL ?? '', process.env.SOCLAAS_API_KEY, 'qwen4:35b', p) },
];

/** 先问一句最简单的；没装、没登录、额度用完的，这次不参加。only：只要名字里有这几个字的。 */
export async function present(only = ''): Promise<Model[]> {
  const asked = ALL.filter((m) => m.name.includes(only));
  const got = await pool(asked, asked.length, async (m) => (await m.ask('What is 17 + 25? Reply with the number only.')).text, 0);
  return asked.filter((m, i) => {
    const r = got[i];
    const here = !(r instanceof Error) && r.includes('42');
    if (!here) process.stderr.write(`${m.name} sits this one out: ${String(r).replace(/\s+/g, ' ').slice(-160)}\n`);
    return here;
  });
}

/** 从回复里取出 JSON。 */
export function json(text: string): Record<string, unknown> {
  const m = /\{[\s\S]*\}/.exec(text);
  if (!m) throw new Error(`no JSON in: ${text.slice(0, 200)}`);
  return JSON.parse(m[0]) as Record<string, unknown>;
}
export const yes = (x: unknown): boolean | null => {
  const s = String(x).toLowerCase();
  return /^(yes|是|true)/.test(s) ? true : /^(no|不|否|false)/.test(s) ? false : null;
};

/** 同时最多几件；失败的重试两次。 */
export async function pool<T, R>(xs: T[], width: number, f: (x: T, i: number) => Promise<R>, retries = 2): Promise<(R | Error)[]> {
  const out: (R | Error)[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: width }, async () => {
    while (next < xs.length) {
      const i = next++;
      for (let n = 0; ; n++) {
        try {
          out[i] = await f(xs[i], i);
          break;
        } catch (e) {
          if (n < retries) continue;
          out[i] = e as Error;
          break;
        }
      }
    }
  }));
  return out;
}
