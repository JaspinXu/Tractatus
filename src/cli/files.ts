import { readFileSync } from 'node:fs';

/** 随程序一起带的文件。源码在 src/cli/，打包后在 dist/，到仓库根目录的层数不同。 */
export function asset(path: string): string {
  for (const up of ['../../', '../']) {
    try {
      return readFileSync(new URL(up + path, import.meta.url), 'utf8');
    } catch {
      // 换一层再找
    }
  }
  throw new Error(`missing file: ${path}`);
}
