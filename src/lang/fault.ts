/** 编译时发现的问题。文字在 messages.ts，这里只记“是什么问题、和什么有关”。 */
export class Fault extends Error {
  readonly code: string;
  readonly args: Record<string, unknown>;
  /** 出问题的原文位置（记号下标），没有就是整句。 */
  readonly tok?: number;

  constructor(code: string, args: Record<string, unknown> = {}, tok?: number) {
    super(code);
    this.code = code;
    this.args = args;
    this.tok = tok;
  }
}
