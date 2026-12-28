/** 英文的词形变化：复数、第三人称、冠词、过去式。只管拼写，不管意思。 */

/** 查表。用 Map 而不是对象：词是人写的，叫 constructor 也不能查出别的东西来。 */
const table = (o: Record<string, string>) => new Map(Object.entries(o));

const PLURALS = table({
  person: 'people', child: 'children', man: 'men', woman: 'women', foot: 'feet', tooth: 'teeth', mouse: 'mice', goose: 'geese',
  datum: 'data', criterion: 'criteria', analysis: 'analyses', index: 'indexes', leaf: 'leaves', knife: 'knives', life: 'lives',
  shelf: 'shelves', half: 'halves', wife: 'wives', loaf: 'loaves', thief: 'thieves', hero: 'heroes', potato: 'potatoes',
  series: 'series', species: 'species', staff: 'staff', software: 'software',
});

function pluralWord(w: string): string {
  // 没有写英文叫法的中文词，不分单复数
  if (!/[a-z\d]$/i.test(w)) return w;
  const low = w.toLowerCase();
  const irregular = PLURALS.get(low);
  if (irregular) return w[0] + irregular.slice(1);
  if (/(s|x|z|ch|sh)$/i.test(w)) return `${w}es`;
  if (/[^aeiou]y$/i.test(w)) return `${w.slice(0, -1)}ies`;
  return `${w}s`;
}

/** 单位的缩写不加 s：90 mg、8 km、100 SGD。 */
export const unitPlural = (w: string): string => (/^[A-Z0-9]+$/.test(w) || /[A-Z]/.test(w.slice(1)) || /^[^aeiou\s]{1,3}$/.test(w) || ['oz', 'min', 'sec', 'ha', 'bpm'].includes(w) || /[^s]s$/.test(w) ? w : plural(w));

/** “member of staff”“ancestor of” 变的是介词前面的词，其余变最后一个词。 */
export function plural(noun: string): string {
  const [head, ...tail] = noun.split(/ (?=(?:of|for|to|in|on|at|with|from|by|against)\b)/);
  const ws = head.split(' ');
  ws.push(pluralWord(ws.pop()!));
  return [ws.join(' '), ...tail].join(' ');
}

const THIRD = table({ be: 'is', have: 'has', do: 'does', go: 'goes' });
export function third(v: string): string {
  const odd = THIRD.get(v);
  if (odd) return odd;
  if (!/[a-z]$/i.test(v)) return v;
  if (/(s|x|z|ch|sh|o)$/i.test(v)) return `${v}es`;
  if (/[^aeiou]y$/i.test(v)) return `${v.slice(0, -1)}ies`;
  return `${v}s`;
}

export function article(word: string): string {
  if (/^(hour|honest|honou?r|heir)/i.test(word)) return 'an';
  if (/^(uni(?!n)|use|usu|eu|one\b|once|ubi|uti)/i.test(word)) return 'a';
  return /^[aeiou]/i.test(word) || /^[FHLMNRSX][A-Z0-9]/.test(word) ? 'an' : 'a';
}

const PEOPLE = new Set(
  ('person customer user member employee manager student teacher patient doctor guest client tenant visitor driver admin administrator reviewer author candidate applicant buyer seller agent child parent friend engineer operator borrower lender owner colleague passenger traveller resident citizen reader borrower judge nurse lawyer officer supervisor boss leader staff worker partner vendor supplier '
  + 'scientist auditor trainee pilot coach cashier analyst accountant technician landlord trustee guarantor contractor claimant insurer chef clerk secretary director president coordinator consultant founder intern volunteer '
  + 'pupil learner instructor professor lecturer tutor researcher developer designer editor writer speaker winner voter mother father brother sister husband wife son daughter subscriber courier dispatcher mechanic electrician farmer '
  + 'inspector surveyor assessor underwriter dealer trader investor shareholder creditor debtor payee payer sponsor donor recipient sender approver requester assignee maintainer contributor athlete artist musician librarian pharmacist '
  + 'dentist surgeon midwife paramedic therapist physician specialist caregiver landlady policyholder cardholder beneficiary '
  + 'patron keeper baker cook waiter waitress receptionist player captain referee umpire cyclist pedestrian tourist traveler commuter firefighter detective witness suspect victim defendant plaintiff prosecutor juror '
  + 'executor lessor lessee roommate neighbour neighbor host organizer organiser attendee participant delegate representative chairperson treasurer bookkeeper banker broker teller adviser advisor planner '
  + 'shopper consumer signatory occupant breeder trainer nanny apprentice examiner scholar principal builder cleaner carer picker packer porter ranger gardener plumber tailor barber hairdresser').split(' '),
);
/** 说的是人吗：用 who 还是 that，能不能问“谁”。 */
export const isPerson = (word: string): boolean => PEOPLE.has(word.toLowerCase().split(' ').at(-1)!)
  || (/(人|员|者|客|师|生|长|手|工|民|友|户|家|商|方|众|官|主|伴|宾|经理|主管|主任|总监|总裁|主席|司机|教练|裁判|教授|秘书|会计|出纳|助理|代表|代理|保安|保姆|警察|士兵|护士|博士|硕士|骑士|战士|院士|人士|女士|男士|股东|房东|董事|监事|同事|同学|家属|亲属|选手|孩子|父母|父亲|母亲|妻子|丈夫|儿子|女儿)$/.test(word)
    && !/(账户|帐户|门户|窗户|博客|花生|时长|施工|手工|国家|地方|配方|处方|器官|五官|民主|自主|卫生|时代表|电代表)$/.test(word));

const PAST = table({
  send: 'sent', pay: 'paid', make: 'made', give: 'given gave', buy: 'bought', sell: 'sold', take: 'taken took', write: 'written wrote', show: 'shown showed', keep: 'kept', hold: 'held', lend: 'lent',
  build: 'built', bring: 'brought', get: 'got gotten', find: 'found', lose: 'lost', leave: 'left', meet: 'met', win: 'won', choose: 'chosen chose', know: 'known knew', see: 'seen saw', do: 'done did',
  begin: 'begun began', break: 'broken broke', draw: 'drawn drew', drive: 'driven drove', forget: 'forgotten forgot', hide: 'hidden hid', withdraw: 'withdrawn withdrew', teach: 'taught', tell: 'told',
  think: 'thought', catch: 'caught', feed: 'fed', lead: 'led', read: 'read', put: 'put', set: 'set', cut: 'cut', hit: 'hit', let: 'let', run: 'run ran', come: 'come came', become: 'become became', grow: 'grown grew', throw: 'thrown threw', wear: 'worn wore', speak: 'spoken spoke', steal: 'stolen stole', ride: 'ridden rode', fly: 'flown flew', eat: 'eaten ate', drink: 'drunk drank', sing: 'sung sang', swim: 'swum swam', sign: 'signed', bid: 'bid', bind: 'bound', deal: 'dealt', fight: 'fought', seek: 'sought', spend: 'spent', split: 'split', stick: 'stuck', strike: 'struck', sweep: 'swept', shut: 'shut', shoot: 'shot', quit: 'quit', cast: 'cast', cost: 'cost', undertake: 'undertaken undertook', oversee: 'overseen oversaw',
});
/** placed、sent、submitted：动词的过去式和过去分词，拿不准要不要双写时两种都认。 */
export function past(v: string): string[] {
  const odd = PAST.get(v);
  if (odd) return odd.split(' ');
  if (/e$/.test(v)) return [`${v}d`];
  if (/[^aeiou]y$/.test(v)) return [`${v.slice(0, -1)}ied`];
  return /[^aeiou][aeiou][^aeiouwxy]$/.test(v) ? [`${v}${v.at(-1)}ed`, `${v}ed`] : [`${v}ed`];
}
