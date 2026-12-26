/** 打包：dist/cli.js（命令行和 MCP，自带依赖）、dist/index.js（给别的程序用）、dist/tractatus.html（网页版，单个文件，双击就能开）。 */
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('..', import.meta.url);
const at = (p) => new URL(p, root);
const shared = { bundle: true, format: 'esm', target: 'es2024', absWorkingDir: decodeURIComponent(root.pathname).replace(/^\/([A-Za-z]:)/, '$1'), logLevel: 'warning', legalComments: 'none' };

await mkdir(at('dist/'), { recursive: true });
await build({ ...shared, entryPoints: ['src/cli/main.ts'], outfile: 'dist/cli.js', platform: 'node', banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } });
await build({ ...shared, entryPoints: ['src/index.ts'], outfile: 'dist/index.js', platform: 'neutral' });

const app = await build({ ...shared, entryPoints: ['site/app.ts'], write: false, platform: 'browser', target: 'es2022', minify: true, loader: { '.tract': 'text' } });
const [html, css, font] = await Promise.all([readFile(at('site/index.html'), 'utf8'), readFile(at('site/style.css'), 'utf8'), readFile(at('site/jost.woff2'), 'base64')]);
// 用函数替换：脚本里的 $ 不能被当成替换记号
const page = html
  .replace('/*STYLE*/', () => css.replace('/*FONT*/', font))
  .replace('/*SCRIPT*/', () => app.outputFiles[0].text.replaceAll('</script', '<\\/script'));
await writeFile(at('dist/tractatus.html'), page);
console.log(`dist/cli.js, dist/index.js, dist/tractatus.html (${Math.round(page.length / 1024)} KB)`);
