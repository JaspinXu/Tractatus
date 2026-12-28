import type { Program } from './lang/compile.ts';
import { suggest as next } from './lang/suggest.ts';
export { compile, Program, type Heading, type Item, type Options, type Problem } from './lang/compile.ts';
/** 写到这里，接下来能写什么。 */
export const suggest = (p: Program, text: string, lang: 'en' | 'zh'): string[] => next(p.lex, text, lang);
export { complete } from './lang/suggest.ts';
export { ask, judge, type Answer, type Finding, type Report, type Todo } from './logic/judge.ts';
export { render, unsaid } from './lang/render.ts';
export { run, type Done, type Run, type RunOptions, type ToolContext, type Tools } from './logic/run.ts';
export { conflicts, stops, type Conflict } from './logic/conflict.ts';
export { settle, type Way } from './logic/settle.ts';
