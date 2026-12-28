/**
 * 指代，还有后半句的主语是谁：同一个字母再说一遍，还是那一个；隔了一句又说“某订单”，说不清是不是同一个；
 * 在“或”的一支里引出来的东西，别处又指回它。
 */
import { fields, mapNP, refill, root } from './build.ts';
import { Fault } from './fault.ts';
import type { Lexicon } from './lexicon.ts';
import type { AskAst, Cond, Id, Lang, Noun, NP, RuleAst } from './types.ts';

/** 主语最里面的那个词。 */
export function subjectOf(c: Cond): NP | undefined {
  const s = c.t === 'apply' ? c.subj : fields(c)[0];
  return s && root(s);
}

type Words = Pick<Lexicon, 'attrs' | 'names' | 'animate'>;
/** 名字、名词、“……的买家”说的是哪一种东西。 */
export function kindBy(x: NP, lex: Words): Id | undefined {
  if (x.t === 'attr') {
    const { type } = lex.attrs.get(x.attr)!;
    return type.k === 'obj' ? type.kind : undefined;
  }
  return x.t === 'name' ? lex.names.get(x.id)!.kind : 'noun' in x && x.noun ? x.noun.kind : undefined;
}
/**
 * 后面跟着一句光有动词的吩咐，会不会听成前面那一位去做？说了“必须”就会。
 * 中文的动词不变形，前面说的是人也会；前面是订单就不会，没有人以为订单去退款。
 */
export function overheard(before: RuleAst['then'][number] | undefined, lang: Lang, lex: Words): boolean {
  if (!before || before.mode === 'do') return false;
  const s = before.c.t === 'apply' ? before.c.subj : fields(before.c)[0];
  const kind = s && kindBy(s, lex);
  return before.mode === 'must' || (lang === 'zh' && !!kind && lex.animate(kind));
}

/**
 * 某顾客是会员，且没有任何订单：中文的主语可以省，是该顾客没有，还是哪里都没有？
 * 前面已经说到了谁，后面的“有、没有”又没有指回去，就有两说。返回这样的几处，和前面说到的是谁。
 * thing：这个名字叫的是一样东西，不是“草稿”这种状态。
 */
export function adrift(ast: RuleAst | AskAst, thing: (id: Id) => boolean): Map<Cond, NP> {
  const out = new Map<Cond, NP>();
  const names = new Set<Id>();
  let who: NP | undefined;
  const look = (x: unknown, f: (y: { t: string; noun?: Noun; letter?: string; id?: Id }) => void) => JSON.stringify(x, (_, y) => { if (y?.t) f(y); return y; });
  const note = (x: unknown) => look(x, (y) => { if (y.t === 'name' && thing(y.id!)) names.add(y.id!); });
  /** 指回了前面说过的。自己里头引出来的不算。 */
  const back = (c: Cond): boolean => {
    const own = new Set<string>();
    const refs: string[] = [];
    let hit = false;
    look(c, ({ t, noun, letter, id }) => {
      if (t === 'new' || t === 'such') [letter, noun!.kind].forEach((k) => k && own.add(k));
      else if (t === 'ref') refs.push(letter ?? noun!.kind);
      hit ||= t === 'you' || (t === 'name' && names.has(id!));
    });
    return hit || refs.some((r) => !own.has(r));
  };
  const seen = (x: NP) => { if (!['const', 'lit', 'agg', 'calc', 'gap', 'gap2', 'you'].includes(x.t)) who = x; };
  const walk = (c: Cond): void => {
    if (c.t === 'and' || c.t === 'or' || c.t === 'nor' || c.t === 'mixed') return c.xs.forEach(walk);
    const s = c.t === 'there' || c.t === 'such' ? undefined : subjectOf(c);
    const open = c.t === 'there' ? !c.own : c.t === 'such' ? !c.all : !!c.led || s?.t === 'none' || (s?.t === 'new' && s.some === 'there');
    if (open && who && !back(c)) out.set(c, who);
    if (c.t === 'such') {
      who = { t: 'ref', noun: c.noun, letter: c.letter };
      if (c.when) walk(c.when);
      walk(c.body);
    }
    // “没有员工批准 O1”没有引出谁来
    if (s && !(c.led && s.t === 'none')) seen(s);
    note(c);
  };
  // 照说出来的先后：“除非”也可以写在前面
  for (const [k, x] of Object.entries(ast)) {
    if (k === 'all') (x as NP[]).forEach((y) => { seen(root(y)); note(y); });
    else if (k === 'then') (x as RuleAst['then']).forEach((y) => walk(y.c));
    else if (k === 'if' || k === 'unless' || k === 'c') walk(x as Cond);
  }
  return out;
}

/** “订单甲……订单甲……”：再说一遍，指的还是甲，不是另外一个。 */
export function recall<T extends RuleAst | AskAst>(ast: T): T {
  const said = new Map<string, string>();
  const np = (x: NP): NP => {
    if (x.t === 'attr' || x.t === 'part') return { ...x, of: np(x.of) };
    if (x.t === 'calc') return { ...x, xs: x.xs.map(np) };
    if (x.t === 'new' && x.letter) {
      if (!x.rel && said.get(x.letter) === JSON.stringify(x.noun)) return { t: 'ref', letter: x.letter };
      if (!said.has(x.letter)) said.set(x.letter, JSON.stringify(x.noun));
    }
    if (x.t === 'agg' && x.such) {
      said.set(x.letter!, JSON.stringify(x.noun));
      return { ...x, such: cond(x.such) };
    }
    return 'rel' in x && x.rel ? { ...x, rel: cond(x.rel) } : x;
  };
  const cond = (c: Cond): Cond => {
    switch (c.t) {
      case 'and':
      case 'or':
      case 'nor':
      case 'mixed': return { ...c, xs: c.xs.map(cond) };
      case 'apply': return { ...c, subj: np(c.subj), body: cond(c.body) };
      case 'such':
        said.set(c.letter, JSON.stringify(c.noun));
        return { ...c, ...(c.when && { when: cond(c.when) }), body: cond(c.body) };
      case 'isa': return { ...c, a: np(c.a), ...(c.rel && { rel: cond(c.rel) }) };
      default: return refill(c, fields(c).map(np));
    }
  };
  if (ast.t === 'ask') return { ...ast, ...(ast.c && { c: cond(ast.c) }), ...(ast.np && { np: np(ast.np) }) };
  return {
    ...ast,
    ...(ast.all && { all: ast.all.map(np) }),
    ...(ast.after && { after: ast.after.map(cond) }),
    ...(ast.if && { if: cond(ast.if) }),
    then: ast.then.map((x) => ({ ...x, c: cond(x.c) })),
    ...(ast.unless && { unless: cond(ast.unless) }),
  };
}

/**
 * “If an order is late and an order is damaged”：后一个 an order 是另外一个，还是可能就是刚才那个？
 * 在同一个关系里（a customer refers a customer）不同的记号指不同的东西；隔了一句，就有两说。起了字母的，字母不同就是不同。
 * 定语里头又套着一个也一样：“every loan that a borrower who takes a loan takes”，他就借了这一笔，算不算？
 */
export function twice(ast: RuleAst | AskAst, overlap: (a: Id, b: Id) => boolean): void {
  type Any = Extract<NP, { noun: Noun }> & { letter?: string; rel?: Cond };
  type One = Extract<NP, { t: 'new' }>;
  const check = (x: One, seen: Any[], near: NP[]) => {
    // 同一个关系里提到了它（a customer refers the customer），就不会是它
    const by = (y: Any) => near.some((z) => z === y || (z.t === 'ref' && (z.letter ? z.letter === y.letter : z.noun?.kind === y.noun.kind && z.noun.prop === y.noun.prop)));
    const old = seen.find((y) => overlap(x.noun.kind, y.noun.kind) && !(x.letter && y.letter) && !by(y));
    if (old) throw new Fault('again-a', { noun: x.letter ? old.noun : x.noun });
  };
  const described = (x: NP): x is Any => 'noun' in x && !!x.noun && 'rel' in x && !!x.rel;
  const inside = (x: NP, owner: Any | undefined, seen: Any[]): Any[] => {
    const r = root(x);
    if (r.t !== 'new') {
      if (described(r)) walk(r.rel!, r, [...seen, r]);
      return seen;
    }
    check(r, seen, owner ? [owner] : []);
    return r.rel ? walk(r.rel, r, [...seen, r]) : [...seen, r];
  };
  const walk = (c: Cond, owner: Any | undefined, seen: Any[]): Any[] => {
    switch (c.t) {
      case 'and': return c.xs.reduce((s, x) => walk(x, owner, s), seen);
      case 'or':
      case 'nor':
      case 'mixed':
        c.xs.forEach((x) => walk(x, owner, seen));
        return seen;
      case 'such': return seen;
      case 'apply': {
        const r = root(c.subj);
        const next = inside(c.subj, owner, seen);
        return walk(c.body, r.t === 'new' ? r : owner, next);
      }
      default: {
        // 同一个关系里的几样，彼此不必再问
        // 某订单的买家提交某订单：买家和订单才是同一个关系里的，前面那张订单不是
        const all = fields(c).map(root);
        const here = fields(c).filter((x) => c.t !== 'pred' || x === root(x)).map(root);
        const mine = all.filter((x): x is One => x.t === 'new');
        mine.forEach((x, i) => check(x, [...seen, ...mine.slice(0, i).filter((y) => !here.includes(y))], [...here, ...(owner && here.some((y) => y.t === 'gap') ? [owner] : [])]));
        // “每个……”“至少 2 个……”只在这半句里，定语里头再说一个，还是要问
        // 哪些订单是损坏的订单的买家提交的：问到的那张，可能就是损坏的那张
        for (const x of all) if (x.t === 'which' || x.t === 'howmany') check(x as unknown as One, mine.filter((y) => !here.includes(y)), here);
        const local = all.filter((x): x is Any => ['each', 'any', 'none', 'notall', 'count', 'which', 'howmany'].includes(x.t));
        const next = mine.reduce((s, x) => (x.rel ? walk(x.rel, x, [...s, ...local]).filter((y) => !local.includes(y)) : s), [...seen, ...mine]);
        for (const x of local) if (x.rel) walk(x.rel, x, [...next, ...local]);
        return next;
      }
    }
  };
  let seen: Any[] = [];
  if (ast.t === 'ask') return void (ast.c && walk(ast.c, undefined, seen));
  for (const x of ast.all ?? []) {
    if (x.t === 'new') seen = [...seen, x];
    else if (described(x)) walk(x.rel!, x, [...seen, x]);
  }
  for (const c of [...(ast.after ?? []), ast.if, ast.unless]) if (c) seen = walk(c, undefined, seen);
  // 结论里的“一个订单”说的是随便哪一个，不和条件里的比；它的定语里头再说一个，就要问了
  for (const { c } of ast.then) {
    const all = [...(c.t === 'apply' ? [root(c.subj), ...(c.body.t === 'and' || c.body.t === 'or' ? c.body.xs : [c.body]).flatMap(fields).map(root)] : fields(c).map(root))].filter((x): x is Any => 'noun' in x && !!x.noun && x.t !== 'ref');
    for (const x of all) if (x.rel) walk(x.rel, x, [...seen, ...all]);
  }
}

/**
 * “If an order is damaged or the order is late, then …”：在“或”的一支里引出来的东西，别处又指回它。
 * 只当作这一支里的“有一个”就说不通，能说通的只有一种：整句话都在说它。把它提到句首。
 * 它的定语跟着走：“If Kim holds a badge that opens a vault or Lee holds the badge”，Lee 拿的也得是能开金库的那种。
 */
export function shared(ast: RuleAst, noun: Noun | undefined, letter: string | undefined): RuleAst | null {
  if (!ast.if) return null;
  let found: Extract<NP, { t: 'new' }> | undefined;
  const same = (x: NP) => x.t === 'new' && (letter ? x.letter === letter : !!noun && !x.letter && x.noun.kind === noun.kind && x.noun.prop === noun.prop);
  const ref = (): NP => (letter ? { t: 'ref', letter } : { t: 'ref', noun: noun! });
  const go = (c: Cond, inOr: boolean): Cond => {
    if (c.t === 'or') return { ...c, xs: c.xs.map((x) => go(x, true)) };
    if (c.t === 'and') return { ...c, xs: c.xs.map((x) => go(x, inOr)) };
    if (!inOr || found || c.t === 'such' || c.t === 'nor' || c.t === 'mixed') return c;
    return mapNP(c, (x) => {
      if (found || !same(x)) return undefined;
      found = x as Extract<NP, { t: 'new' }>;
      return ref();
    });
  };
  const cond = go(ast.if, false);
  if (!found) return null;
  // “如果小安提交某订单，或 O1 延误，则为该订单退款”：另一支没有说到它，“该订单”就没有着落
  const it1 = JSON.stringify(ref());
  const missing = (c: Cond): boolean => (c.t === 'or' ? c.xs.some((x) => JSON.stringify(x).includes(it1)) && !c.xs.every((x) => JSON.stringify(x).includes(it1)) : c.t === 'and' ? c.xs.some(missing) : false);
  if (missing(cond)) return null;
  const rel = found.rel && { rel: found.rel };
  const it: NP = letter ? { t: 'new', noun: found.noun, letter, ...rel } : { t: 'each', noun: found.noun, ...rel };
  // 它的定语里指着已经提出来的，就排在后面
  const all = ast.all ?? [];
  const after = all.some((y) => JSON.stringify(found!.rel ?? '').includes(y.t === 'new' && y.letter ? `"letter":"${y.letter}"` : `{"t":"ref","noun":${JSON.stringify((y as { noun?: Noun }).noun)}}`));
  return { ...ast, all: after ? [...all, it] : [it, ...all], if: cond };
}
