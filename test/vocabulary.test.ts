/**
 * 3.263 词的意思由作者自己定。词和词碰到一起，会不会生出新的歧义？
 *
 * 别的测试共用一套词（顾客、订单、商店）。这里每一组自带词汇，都是写真文件时会用的那种：
 * 属性和事物同名（还款有贷款）、词里包着“和”“或”“有”、一个词套着另一个词。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile, judge, render } from '../src/index.ts';

const HOSPITAL = `A nurse is a kind of thing. = 护士是一种事物。
A patient is a kind of thing. = 病人是一种事物。
A dose is a kind of thing. = 剂次是一种事物。
A ward is a kind of thing. = 病房是一种事物。
A nurse can give a dose to a patient. = 护士可以把剂次发给病人。
A patient has a ward. = 病人有病房。
A ward has a capacity, which is a number. = 病房有容量，是数字。
N1 is a nurse.`;
const LOANS = `A borrower is a kind of thing. = 借款人是一种事物。
A loan is a kind of thing. = 贷款是一种事物。
SGD is a unit. = 新元是一种单位。
A loan has a borrower. = 贷款有借款人。
A loan has a principal in SGD. = 贷款有本金，以新元计。
A borrower can renew a loan. = 借款人可以续借贷款。
You can freeze a loan. = 你可以冻结贷款。`;
const GARAGE = `A garage is a kind of thing. = 车库是一种事物。
A car is a kind of thing. = 汽车是一种事物。
A garage has a car. = 车库有汽车。
A garage can wash a car. = 车库可以清洗汽车。`;
const ROSTER = `An employee is a kind of thing. = 员工是一种事物。
A shift is a kind of thing. = 班次是一种事物。
An employee can work a shift on a date.
An employee has a boss, which is an employee. = 员工有上级，是员工。
An employee has a level, which is a number. = 员工有级别，是数字。
An employee can have a sponsor, which is an employee. = 员工可以有保荐人，是员工。
An employee can be ready. = 员工可以是就绪的。
Ann is an employee. = 小安是员工。
Bob is an employee. = 小博是员工。`;
const LAW = `当事人是一种事物。和解协议是一种事物。当事人可以签署和解协议。
公司是一种事物。新元是一种单位。公司有负债，以新元计。公司有或有负债，以新元计。
员工是一种事物。员工可以是有权限的。员工可以是在休假的。小王是员工。
贷款是一种事物。贷款可以是不良贷款。你可以核销贷款。
护士是一种事物。药是一种事物。病人是一种事物。护士可以把药发给病人。`;
const CODE = `A test is a kind of thing. = 测试是一种事物。
A file is a kind of thing. = 文件是一种事物。
A test can cover a file. = 测试可以覆盖文件。
You can edit a file. = 你可以编辑文件。
You can run a test. = 你可以运行测试。`;

const WARDS = `A ward is a kind of thing. = 病房是一种事物。
A patient is a kind of thing. = 病人是一种事物。
A nurse is a kind of thing. = 护士是一种事物。
A patient can stay in a ward. = 病人可以住在病房。
A nurse can look after a patient. = 护士可以照看病人。
A dose is a kind of thing. A nurse can give a dose. A nurse can witness a dose.
mg is a unit. A dose has an amount in mg.
P1 is a patient. D1 is a dose.`;

const last = (words: string, text: string) => {
  const p = compile(`${words}\n${text}`);
  const bad = p.problems.find((x) => x.item !== p.items.length - 1);
  assert.equal(bad, undefined, `${bad?.text}`);
  return { p, x: p.items.at(-1)!, problem: p.problems[0] };
};

/** 收下的：说成另一种话再读回来，还是这个意思。 */
const TAKEN: [words: string, text: string, en: string, zh: string][] = [
  // “病房是该病房的病人”：“该病房”不会是病人自己的病房，那样就等于没说（5.5303）
  [HOSPITAL, 'For every ward, the number of patients whose ward is the ward must be at most the ward\'s capacity.', 'For every ward, the number of patients whose ward is the ward must be at most the ward\'s capacity.', '对于每个病房，病房是该病房的病人的数量必须不超过该病房的容量。'],
  [LOANS, '如果某借款人续借某贷款，则该贷款的借款人必须是该借款人。', 'If a borrower renews a loan, then the loan\'s borrower must be the borrower.', '如果某借款人续借某贷款，则该贷款的借款人必须是该借款人。'],
  // “该汽车”说的也可能是车库的那辆，换成字母来叫
  [GARAGE, 'A garage must not wash a car unless the car is the garage\'s car.', 'For every garage A and every car B, if B is not A\'s car, then A must not wash B.', '对于每个车库甲和每个汽车乙，如果乙不是甲的汽车，则甲不得清洗乙。'],
  // 禁止的是随便哪个班次，条件里说过的那个也算
  [ROSTER, 'If Ann works a shift on 2027-01-05, then Ann must not work a shift on 2027-01-06.', 'If Ann works a shift on 2027-01-05, then Ann must work no shift on 2027-01-06.', '如果小安 work 某班次 on 2027-01-05，则小安不得 work 任何班次 on 2027-01-06。'],
  // 上级也是员工，可“该员工”说的还是前面那一位
  [ROSTER, '任何员工的上级的级别都必须超过该员工的级别。', 'Every employee\'s boss\'s level must be more than the employee\'s level.', '每个员工的上级的级别都必须超过该员工的级别。'],
  // 词里的“和”“或”“有”不是连词，也不是动词
  [LAW, '任何当事人都不得签署任何和解协议。', 'Every 当事人 must 签署 no 和解协议.', '任何当事人都不得签署任何和解协议。'],
  [LAW, '任何当事人都不得签署和解协议。', 'Every 当事人 must 签署 no 和解协议.', '任何当事人都不得签署任何和解协议。'],
  [LAW, '对于每个公司，该公司的负债 + 该公司的或有负债必须低于 100 新元。', 'For every 公司, the 公司\'s 负债 + the 公司\'s 或有负债 must be less than 100 新元.', '对于每个公司，该公司的负债 + 该公司的或有负债必须低于 100 新元。'],
  [LAW, '小王是有权限的。', '小王 is 有权限.', '小王是有权限的。'],
  [LAW, '核销每个不良贷款。', '核销 every 不良贷款.', '核销每个不良贷款。'],
  // “有”是什么关系，定语里说了
  [WARDS, '任何病房都不得有超过 2 个住在该病房的病人。', 'For every ward, there must be at most 2 patients who stay in the ward.', '对于每个病房，必须有至多 2 个住在该病房的病人。'],
  [WARDS, 'If a ward has no patient who stays in the ward, then P1 stays in the ward.', 'For every ward, if no patient stays in the ward, then P1 stays in the ward.', '对于每个病房，如果任何病人都不住在该病房，则 P1 住在该病房。'],
  [WARDS, '任何病房都不得有任何住在该病房的病人。', 'For every ward and every patient, the patient must not stay in the ward.', '对于每个病房和每个病人，该病人不得住在该病房。'],
  [WARDS, 'No ward may have any patient who stays in the ward.', 'For every ward and every patient, the patient must not stay in the ward.', '对于每个病房和每个病人，该病人不得住在该病房。'],
  [WARDS, '每个病房都必须有住在该病房的病人。', 'For every ward, at least 1 patient must stay in the ward.', '对于每个病房，至少 1 个病人必须住在该病房。'],
  // 前面说到了 P1，“没有任何护士”听着像是 P1 没有护士
  [WARDS, 'If P1 stays in a ward and there is no nurse, then P1 must not stay in the ward.', 'If P1 stays in a ward and there is no nurse, then P1 must not stay in the ward.', '如果 P1 住在某病房，且不存在任何护士，则 P1 不得住在该病房。'],
  [WARDS, 'If there is no nurse and P1 stays in a ward, then P1 must not stay in the ward.', 'If there is no nurse and P1 stays in a ward, then P1 must not stay in the ward.', '如果没有任何护士，且 P1 住在某病房，则 P1 不得住在该病房。'],
  // 有人照看了，就不许别人再照看：说的是别人
  [WARDS, 'If a nurse looks after a patient, then no nurse may look after the patient.', 'If a nurse looks after a patient, then no nurse may look after the patient.', '如果某护士照看某病人，则任何护士都不得照看该病人。'],
  // “the dose”是前面说的那一剂，连同它的量：两边说的都是它
  [WARDS, 'If a nurse gives a dose with an amount of more than 5 mg or the nurse witnesses the dose, then the nurse must look after P1.', 'For every dose whose amount is more than 5 mg and every nurse, if the nurse gives the dose or the nurse witnesses the dose, then the nurse must look after P1.', '对于每个 amount 超过 5 mg 的 dose 和每个护士，如果该护士 give 该 dose，或该护士 witness 该 dose，则该护士必须照看 P1。'],
  // 说的是同一剂
  [WARDS, 'No nurse may both give a dose and witness the dose.', 'For every dose and every nurse, it must hold that the nurse does not give the dose or the nurse does not witness the dose.', '对于每个 dose 和每个护士，必须满足：该护士没有 give 该 dose，或该护士没有 witness 该 dose。'],
  // 缩写的单位不加 s
  [WARDS, "D1's amount is 90 mg.", "D1's amount is 90 mg.", 'D1 的 amount 是 90 mg。'],
];
for (const [words, text, en, zh] of TAKEN) {
  test(`收下：${text}`, () => {
    const { p, x, problem } = last(words, text);
    assert.equal(problem, undefined, problem?.text);
    assert.equal(p.say(x, 'en'), en);
    assert.equal(p.say(x, 'zh'), zh);
  });
}

test('名字里有“和”：是一个还是两个，要写清楚', () => {
  const names = (text: string) => { const p = compile(text); return p.problems.length ? p.problems.map((x) => x.code) : [...p.lex.names.values()].map((x) => p.lex.word(x, 'zh')); };
  for (const [name, ask] of [['张和平', '「张和平」是人'], ['安神和胃丸', '「安神和胃丸」是人'], ['中和堂', '「中和堂」是人']]) {
    const [problem] = compile(`人是一种事物。\n${name}是人。`).problems;
    assert.equal(problem.code, 'name-and');
    assert.ok(problem.text.includes(ask), problem.text);
  }
  assert.match(compile('A company is a kind of thing.\nSmith and Sons is a company.').problems[0].text, /"Smith and Sons" is a company/);
  assert.deepEqual(names('人是一种事物。\n「张和平」是人。'), ['张和平']);
  assert.deepEqual(names('A company is a kind of thing.\n"Smith and Sons" is a company.'), ['Smith and Sons']);
  for (const and of ['和', '与', '及', '以及', '、']) assert.deepEqual(names(`人是一种事物。\n小王${and}小李是人。`), ['小王', '小李']);
  assert.deepEqual(names('A company is a kind of thing.\nSmith and Sons are companies.'), ['Smith', 'Sons']);
  // 换一种语言说，名字还是那个名字
  const p = compile('人是一种事物。人可以是忙的。\n「张和平」和小王是人。张和平是忙的。哪些人是忙的？');
  for (const lang of ['en', 'zh'] as const) assert.deepEqual(compile(render(p, lang)).items.map((x) => x.id), p.items.map((x) => x.id));
});

test('字母和汉字连着写的名字，两种语言都认得', () => {
  const p = compile('楼是一种事物。楼可以是旧的。\nA座、3号楼和浙A是楼。A座是旧的。');
  assert.deepEqual(p.problems, []);
  for (const lang of ['en', 'zh'] as const) assert.deepEqual(compile(render(p, lang)).items.map((x) => x.id), p.items.map((x) => x.id), render(p, lang));
});

/** 有几种意思的：每一种都列出来。 */
const SPLIT: [words: string, text: string, readings: string[]][] = [
  // 给每位病人的是不是同一剂？主语是谁，都一样说不清
  [HOSPITAL, 'N1 must give at least 1 dose to every patient.', ['There must be a dose that N1 gives to every patient.', 'For every patient, there must be a dose that N1 gives to the patient.']],
  [HOSPITAL, 'Every nurse must give at least 1 dose to every patient.', ['For every nurse, there must be a dose that the nurse gives to every patient.', 'For every nurse and every patient, there must be a dose that the nurse gives to the patient.']],
  [HOSPITAL, 'No nurse may give more than 3 doses to any patient.', ['For every nurse, there must be at most 3 doses that the nurse gives to at least 1 patient.', 'For every nurse and every patient, the nurse must give at most 3 doses to the patient.']],
  [HOSPITAL, '每个护士都必须把至少 1 个剂次发给每个病人。', ['对于每个护士，必须有至少 1 个该护士发给每个病人的剂次。', '对于每个护士和每个病人，必须有至少 1 个该护士发给该病人的剂次。']],
  // with 说的是紧挨着的那位，还是外面那位
  [`${ROSTER}\nAn employee can help an employee. = 员工可以帮助员工。`, 'Every employee who helps an employee with a level of more than 5 is ready.', ['Every employee who helps an employee whose level is more than 5 is ready.', 'Every employee who helps an employee and whose level is more than 5 is ready.']],
  // “都”只说明两个都算，没说是两位的上级，还是小安本人和小博的上级
  [ROSTER, '小安和小博的上级都是就绪的。', ['小安的上级是就绪的，且小博的上级是就绪的。', '小安是就绪的，且小博的上级是就绪的。']],
];
for (const [words, text, want] of SPLIT) test(`说不清：${text}`, () => assert.deepEqual(last(words, text).problem?.readings?.map((r) => r.text), want));

/** 不收的：说得出真正的缘故。 */
const WHY: [words: string, text: string, code: string, hint: string][] = [
  [LOANS, 'Freeze every loan whose borrower is the borrower.', 'no-referent', 'has not introduced a borrower'],
  [HOSPITAL, 'N1 must give a dose.', 'needs-more', '“to …” is missing'],
  [ROSTER, 'Every employee must have a sponsor who is ready.', 'has-who', 'the employee\'s sponsor is'],
  [ROSTER, 'Every employee who frobs Ann must be ready.', 'undefined', 'frobs'],
  [ROSTER, 'The boss of every employee who is ready\'s level must be 5.', 'phrase', 'goes with the word right before it'],
  [CODE, 'Run every test that covers a file that you edit.', 'phrase', 'a step, not a state of things'],
  [CODE, '运行每个覆盖你编辑的文件的测试。', 'phrase', '你做的事是一步'],
  [LAW, '每个当事人都必须签署和解协议。', 'bare-noun', '任何和解协议'],
  [LAW, '每个公司的负债 + 该公司的或有负债都必须低于 100 新元。', 'quantified-sum', '对于每个公司'],
  [LAW, '小王有权限。', 'say-is', '是有权限的'],
  [WARDS, 'Every ward must have at most 2 patients.', 'has-what', '“at most 2 patients stay in the ward”'],
  [WARDS, '每个病房都必须有至多 2 个病人。', 'has-what', '“至多 2 个病人住在该病房”'],
  [WARDS, 'If a nurse gives a dose and every ward has at least 1 patient that the nurse looks after, then P1 stays in every ward.', 'has-what', 'who stay in the ward'],
  [WARDS, 'No nurse who is not trained may run a ward.', 'undefined', 'trained'],
];
for (const [words, text, code, hint] of WHY) {
  test(`说得出缘故：${text}`, () => {
    const { problem } = last(words, text);
    assert.equal(problem?.code, code, problem?.text);
    assert.ok(problem.text.includes(hint), problem.text);
  });
}

const SHOP = '顾客是一种事物。订单是一种事物。商店是一种事物。顾客可以提交订单。顾客可以推荐顾客。订单可以是可退款的。顾客可以是会员。\n';
const STORE = 'A customer is a kind of thing. An order is a kind of thing. A customer can place an order. A customer can refer a customer. An order can be refundable. A customer can be a member.\n';
test('不像一个词的，括起来就是一个词；写回去也括着，再读还是它', () => {
  for (const text of ['顾客可以「免费提交」订单。', '订单可以是「不可退款」的。', '「加急订单也」是一种订单。', '「东方商店」是商店。', '「员工」是顾客。', '订单有「总额通常」，是日期。', '顾客可以「推荐自己」。']) {
    const p = compile(SHOP + text);
    assert.deepEqual(p.problems.map((x) => x.text), [], text);
    assert.equal(p.say(p.items.at(-1)!, 'zh'), text);
  }
  for (const text of ['A customer can "place for free" an order.', 'An order can be "non-refundable".', 'A customer can be a "non-member".', 'An order has an "only fee", which is a date.', 'A customer can "quickly refer" a customer.']) {
    const p = compile(STORE + text);
    assert.deepEqual(p.problems.map((x) => x.text), [], text);
    assert.equal(p.say(p.items.at(-1)!, 'en'), text);
  }
  // 换一种语言说，也还读得回来
  const p = compile(`${SHOP}顾客可以「免费提交」订单。小安是顾客。O1 是订单。小安免费提交 O1。小安提交 O1 吗？`);
  for (const lang of ['en', 'zh'] as const) assert.deepEqual(compile(render(p, lang)).problems.map((x) => x.text), [], render(p, lang));
  assert.deepEqual(judge(p).answers.map((a) => a.text), ['不是。']);
});

test('正经的词不用括：own a file、be subject to a fee、还款日、或有负债、只读、和解、参与', () => {
  for (const [words, text] of [
    [STORE, 'A customer can own an order.'], [STORE, 'An order can be subject to a customer.'], [STORE, 'An order has a monthly fee, which is a number.'], [STORE, 'An order can be allowed.'],
    [SHOP, '订单有还款日，是日期。'], [SHOP, '订单有或有负债，是数字。'], [SHOP, '订单可以是只读的。'], [SHOP, '顾客可以和顾客和解。'], [SHOP, '顾客可以参与订单。'], [SHOP, '订单可以是不合格的。'], [SHOP, '顾客可以是黄金会员。'], [SHOP, '张艺是顾客。'], [SHOP, '甲方、乙方是顾客。'], [SHOP, '商店有流动资产，是数字。商店有非流动资产，是数字。'], [SHOP, '顾客可以租商店。顾客可以出租商店。'],
    [STORE, 'A customer can lock an order. A customer can unlock an order.'], [STORE, 'A customer can prove an order. A customer can improve an order.'], [STORE, 'A customer can sign an order. A customer can sign off an order.'], [STORE, 'An order can be stalled. An order can be installed.'], [SHOP, '东方商店是一种商店。'],
  ]) assert.deepEqual(compile(words + text).problems.map((x) => x.text), [], text);
});

test('“施工单位是一种单位”：单位自己是一种事物时，说的是种类；列举里带着“和”的一项，还是一项', () => {
  const p = compile('单位是一种事物。许可证是一种事物。施工单位是一种单位。施工单位可以申请许可证。甲公司是施工单位。');
  assert.deepEqual(p.problems.map((x) => x.text), []);
  const values = (text: string) => { const q = compile(text); assert.deepEqual(q.problems.map((x) => x.text), [], text); return [...q.lex.names.values()].map((x) => x.forms.en ?? x.forms.zh); };
  assert.deepEqual(values('A team is one of: sales, research and development, admin.'), ['sales', 'research and development', 'admin']);
  assert.deepEqual(values('A team is one of: sales, admin and support.'), ['sales', 'admin', 'support']);
  assert.deepEqual(values('部门是以下之一：销售、研发和测试、行政。'), ['销售', '研发和测试', '行政']);
  // 写回去时括起来，再读还是那几项
  for (const text of ['A team is one of: sales, research and development, admin.', '部门是以下之一：销售、研发和测试、行政。']) {
    const q = compile(text);
    assert.deepEqual(compile(render(q, q.items[0].lang)).lex.names.size, 3);
  }
  assert.deepEqual(compile(`${SHOP}订单有一个收件人，是顾客。小安是顾客。O1 是订单。O1 的收件人是小安。`).problems.map((x) => x.text), []);
});

test('“甲”是一位顾客的名字，就不能再当字母，指随便哪一位', () => {
  const code = (text: string) => compile(text).problems.map((x) => x.code);
  assert.deepEqual(code(`${SHOP}甲、乙是顾客。如果顾客甲推荐某顾客，则甲是会员。`), ['letter-taken']);
  assert.deepEqual(code(`${STORE}"B" is a customer. If customer B refers customer C, then B is a member.`), ['letter-taken']);
  assert.deepEqual(code(`${SHOP}甲、乙是顾客。甲推荐乙。如果顾客丙推荐顾客丁，则丙是会员。`), []);
  // 英文里写的是 customer A，译成中文不能译成“顾客甲”
  const p = compile(`${STORE}甲 and 乙 are customers. If customer A refers customer B, then A is a member.`);
  const zh = compile(render(p, 'zh'));
  assert.deepEqual(zh.problems.map((x) => x.text), []);
  assert.deepEqual(zh.items.map((x) => x.id), p.items.map((x) => x.id));
});
