/** 指纹画成 4×4 的真值表：同一个意思，永远是同一枚。 */
export function glyph(id: string | undefined): string {
  const cells = Array.from({ length: 16 }, (_, i) => `<rect x="${(i % 4) * 7 + 0.5}" y="${Math.floor(i / 4) * 7 + 0.5}" width="6" height="6" opacity="${!id || bits(id)[i] ? 1 : 0.16}"/>`);
  return `<svg class="glyph" viewBox="0 0 28 28" aria-hidden="true">${cells.join('')}</svg>`;
}

/** 从指纹里取 16 位；太满或太空的换一段取，免得看着都一样。 */
function bits(id: string): boolean[] {
  const all = [...id].flatMap((c) => [8, 4, 2, 1].map((b) => (parseInt(c, 16) & b) > 0));
  for (let from = 0; from + 16 <= all.length; from += 4) {
    const part = all.slice(from, from + 16);
    const n = part.filter(Boolean).length;
    if (n >= 5 && n <= 11) return part;
  }
  return all.slice(0, 16);
}

/** 三位顾客、三件商品，谁喜欢哪一件：命题是现实的图像（4.01）。 */
export function picture(links: [number, number][]): string {
  const x = (i: number) => 11 + i * 20;
  return `<svg class="picture" viewBox="0 0 62 46" aria-hidden="true">${links.map(([a, b]) => `<path d="M${x(a)} 9L${x(b)} 37"/>`).join('')}${[0, 1, 2].map((i) => `<circle cx="${x(i)}" cy="8" r="5"/><rect x="${x(i) - 5}" y="33" width="10" height="10" opacity="${links.some(([, b]) => b === i) ? 1 : 0.35}"/>`).join('')}</svg>`;
}
