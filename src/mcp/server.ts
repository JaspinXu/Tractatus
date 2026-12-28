/** MCP 服务：让任何接得上 MCP 的 agent 都能检查、提问、翻译。文字由对方给，这里不读写任何文件。 */
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { asset } from '../cli/files.ts';
import { toJson } from '../cli/report.ts';
import { ask, compile, conflicts, judge, render } from '../index.ts';
import { unsaid } from '../lang/render.ts';
import { lineCol } from '../lang/text.ts';

const TEXT = z.string().describe('The whole text in Tractatus, definitions included.');
const text = (s: string, isError = false) => ({ content: [{ type: 'text' as const, text: s }], ...(isError && { isError }) });

function createServer(): McpServer {
  const server = new McpServer({ name: 'tractatus', version: JSON.parse(asset('package.json')).version }, {
    instructions: 'Tractatus is a controlled language, in English or Chinese, in which every sentence has exactly one meaning. Call `guide` once before writing it. Write the text, `check` it, and settle what it reports: when a sentence has several readings, or two rules clash, show them to the person and let them choose.',
  });
  server.registerTool('guide', { title: 'How to write Tractatus', description: 'The language on one page: how to define words and write facts, rules, requirements, commands and questions, and what to write instead of ambiguous phrases.', inputSchema: z.object({}), annotations: { readOnlyHint: true } },
    async () => text(asset('skills/tractatus/SKILL.md').replace(/^---[\s\S]*?---\n/, '')));
  server.registerTool('check', {
    title: 'Check a text',
    description: 'Read a Tractatus text. Reports sentences that are not understood or have several readings (listing each reading), rules that contradict each other (with a concrete situation), requirements not met, what cannot be told because a number is missing (`unsure`), the answers to its questions, and what is to be done. `ruledOut` and `notes` are remarks, not faults.',
    inputSchema: z.object({ text: TEXT }),
    annotations: { readOnlyHint: true },
  }, async (a) => {
    const p = compile(a.text);
    return text(JSON.stringify(toJson({ at: (i) => lineCol(a.text, i) }, p, judge(p), conflicts(p)), null, 1));
  });
  server.registerTool('ask', {
    title: 'Ask a question',
    description: 'Answer a question about a Tractatus text, with a proof for questions that start with “Why” (or 为什么). The question is itself written in Tractatus.',
    inputSchema: z.object({ text: TEXT, question: z.string().describe('For example “Which orders are refundable?” or “Why is O2 not refundable?”') }),
    annotations: { readOnlyHint: true },
  }, async (a) => {
    const r = ask(compile(a.text), a.question);
    return text(r.text + (r.problem?.readings ?? []).map((x, i) => `\n${i + 1}. ${x.text}`).join(''), !!r.problem);
  });
  server.registerTool('say', {
    title: 'Say it in the other language',
    description: 'Render a whole Tractatus text in English or Chinese. Every sentence is read back and keeps exactly the same meaning. Words are translated by the “=” definitions in the text; a word without one keeps its original form.',
    inputSchema: z.object({ text: TEXT, in: z.enum(['en', 'zh']) }),
    annotations: { readOnlyHint: true },
  }, async (a) => {
    const p = compile(a.text);
    if (p.problems.length) return text(p.problems.map((x) => `${x.line}:${x.col} ${x.text}`).join('\n'), true);
    // 换不了语言的句子留着原文，另说明一行
    return text([render(p, a.in), ...unsaid(p, a.in)].join('\n'));
  });
  return server;
}

export async function serve(): Promise<void> {
  serveStdio(createServer);
}
