# Tractatus

> Cuius rei ideam mirabilem sane detexi. Hanc marginis amplitudo facile capit.
>
> "I have discovered a truly marvelous idea for this, which this margin is just wide enough to contain."

In 1921, Wittgenstein wrote in the Tractatus Logico-Philosophicus: "What can be said at all can be said clearly; and whereof one cannot speak thereof one must be silent." He imagined that language and the world share a single logical structure, so that every sentence pictures one definite state of affairs. Everyday language falls short of this. The same sentence can often mean several things.

For a hundred years, we have been patching the gap. Machines could not grasp what people meant, so we built intent recognition. People could not understand one another's languages, so we built translation. People and machines could not find common ground, so we built human–computer interaction. And people had to learn the machine's language, so we built programming. Large language models did not close the gap; they multiplied the patches. We feared they would misread us, so we invented prompt engineering. We feared they would search for the wrong thing, so we invented query rewriting. We feared they would carry a mistake all the way through, so we built agent harnesses with layer upon layer of clarification, validation and retries. These fields look unrelated, yet they all spring from the same fracture: what we say has never been quite the same as what we mean.

We want to close that fracture at its source, with a new language that has logic for its bones and familiar words for its skin. It reads like speech, but every sentence has exactly one meaning. Words are defined before they are used. Rules stay consistent with one another, and contradictions surface at once. A person writes it, and a machine can execute it without guessing. Render it in another language, and the meaning does not shift.

When that day comes, prompts will no longer need polishing, queries will no longer need rewriting, and agents will no longer need to second-guess and repair. To say a thing clearly will be to get it done. Intent recognition, translation, human–computer interaction and programming, along with every patch the age of large models has made for ambiguity, will dissolve into a single language. That is why we propose Tractatus.

---

中文：[README.md](README.md)

![A real session in the page: settling what one sentence means, resolving three clashes, then adding a rule in Chinese](docs/media/demo.webp)

This is the real page at work. First one sentence is given one meaning. Then three pairs of rules that contradict each other are settled by saying which one gives way. Then a rule is added in Chinese: the English appears as it is written, and its clash with sentence 2.4 is wired up in red at once.

## What it is

Tractatus is a **controlled natural language**, with a compiler that reads it and a runner that carries it out. Its words and sentence patterns are borrowed from English and Chinese, and only the part that has one meaning is let in. So it can be read without being learned, and writing it means keeping to the rules. It is for words that someone or something is going to act on, such as policies, limits and instructions for agents, not for everyday talk.

A text defines its words, then states its rules, then describes the cases:

```tractatus new
An employee is a kind of thing. A claim is a kind of thing. SGD is a unit.
A claim has an amount in SGD. A claim can be pre-approved. An employee can approve a claim.

No employee may approve a claim, unless the claim's amount is at most 1000 SGD or the claim is pre-approved.

Ann and Bob are employees. C1, C2 and C3 are claims.
C1's amount is 1200 SGD. Ann approves C1.
Ann approves C2.
C3's amount is 3000 SGD. C3 is pre-approved. Bob approves C3.
```

The compiler reads it and says who broke the rule. C2 has no amount, so nobody is accused and nobody is cleared; the missing number is named:

```console
$ tractatus check examples/expense-audit.tract
✗ Not as required: Ann approves C1.
…
? Whether this is met cannot be told: C2's amount is not given.
…
```

![Today every listener guesses, and every guess needs a patch; with Tractatus the speaker settles it once, and everyone gets the same meaning](docs/media/idea.en.svg)

## Try it

Node 22.18 or later.

```bash
git clone https://github.com/JaspinXu/Tractatus.git
cd Tractatus
npm install      # also builds it
npm link         # makes the tractatus command available
```

The quickest look is to double-click `dist/tractatus.html`. The page is one file, works offline, and keeps what you write in your own browser. On the command line:

| Command | What it does |
|---|---|
| `tractatus check FILE` | Reads it: unclear sentences, rules that contradict each other, requirements not met, and answers to the questions in the text |
| `tractatus ask FILE "Question?"` | One more question, in English or Chinese; start with “Why” to get the proof |
| `tractatus say FILE --in zh` | The whole text in the other language; `--in logic` shows the bones |
| `tractatus run FILE --tools T.mjs` | Carries it out; with `--dry` it only lists what is to be done |
| `tractatus words FILE` | Where the meaning of each word comes from, and which ones someone has to judge |

**For agents:** `claude mcp add tractatus -- tractatus mcp` connects the MCP server. Or put [`skills/tractatus`](skills/tractatus/SKILL.md) in the skills folder: the agent then writes Tractatus, and corrects itself from the compiler's messages.

## What it does

**An unclear sentence is turned back at once.** The compiler counts the ways a sentence can be read. If there is more than one, it does not accept the sentence; it lists how to say each, and you pick.

```console
$ tractatus check examples/likes-draft.tract
✗ 2.1  examples/likes-draft.tract:10:1  3.25
     Every customer likes a product.
     This sentence has 2 readings: the same one for all, or one each? Say the one you mean:
       1  Every customer likes at least 1 product.
       2  There is a product that every customer likes.
…
```

**Rules that contradict each other are found before they are used.** There is not a single order yet, and it already says which rules will clash, in what situation, and what to change once you decide which one gives way.

```console
$ tractatus check examples/refund-draft.tract
⚡ 2.1 and 2.4 clash
     2.1   If an order's age is at most 30 days, then the order is refundable.
     2.4   No order that is a final sale is refundable.
     When  An order is a final sale, and the order's age is 10 days.
     Then  The order is refundable, and the order is not refundable.
     To settle it, say which one wins:
       2.4 wins   2.1   If an order's age is at most 30 days, then the order is refundable, unless the order is a final sale.
…
```

Some contradictions only show when several sentences are put together. In the next file every fund must hold at least 60% in equities and at least 30% in bonds, a conservative fund at least 20% in cash, and the three must add up to the whole. Each rule is fine alone, and so is every pair. The rules in that file are written in Chinese; the answer can still come in English:

```console
$ tractatus check examples/fund-draft.tract --lang en
⚡ 2.1, 2.2, 2.3 and 2.4 cannot all be met
…
     When  A fund is conservative, and the fund's size is 1 SGD.
…
```

**Every answer can name its grounds:** the sentences it follows from, or what is still missing.

```console
$ tractatus ask examples/refund.tract "Why is O2 not refundable?"
Nothing makes it so.
· Sentence 2.1 would need: O2's age is at most 30 days. But O2's age is 45 days.
· Sentence 2.2 would need: O2's customer is a member.
· Sentence 2.3 would need: O2 is damaged.
```

**Connect the tools, and it is carried out.** The text says what can be looked up, what has to be judged and what can be done. This one decides whether code changes may be merged: it asks what has to be asked, looks up what can be looked up, merges one change and asks the author about the other. While any two rules still contradict each other, it does not start.

```console
$ tractatus run examples/release.tract --tools examples/release-tools.mjs
? Is Keys a secret? yes
? What is C1's size? 6
? What is C2's size? 180
? Is Readme a secret? no
? Is Parser a secret? no
  [git] merge C1
✓ Merge C1.  (2.4)
  [chat] @Omar: is C2 meant to go out?
✓ Ask Omar about C2.  (2.5)
Done: 2 things, 5 questions asked
```

**In another language, the meaning stays the same.** Every sentence has a fingerprint computed from its meaning: the small squares down the middle of the page. A translation is read back, and only given out if the fingerprint is the same. One text can also mix the two languages.

## What it is for

- **Policies and risk rules:** loan screening, investment limits, refunds, expenses, access. You know which rules contradict each other before they go live, and every decision can name its sentence, which makes review and audit easier.
- **Instructions for agents:** what it may do, what it must ask about first, what it must never do, in words it does not have to guess at. If something is unclear, it does not start.
- **Documents that must agree in two languages:** terms, internal rules, product rules. Change one side and the other follows.
- **Requirements and acceptance:** the examples written into the text (“Is O1 refundable? Yes.”) are checked every time.

## Tried on real models

![How each model read each rule: a jumble on the left, as people normally write it; even rows on the right, in Tractatus](docs/media/readings.en.svg)

<!-- read-en -->
Each rule has two readings, and 6 models read it 3 times each. On the left is how people normally write it: 10 of 19 rules in English and 7 of 16 in Chinese were read in more than one way, and when the same model met the same rule in the other language, its reading changed 27 times out of 96. On the right the two meanings are said in Tractatus, with no introduction to the language: 1254 of 1260 readings were right (99.5%).
<!-- / -->

<!-- cost-en -->
Vagueness also costs money: the 3 models that report their usage wrote 7 to 11 times as many tokens per rule on the ordinary wording, all of the difference being hidden thinking.
<!-- / -->

<!-- write-en -->
Most models can write it, too. Given one page of instructions and six policies they had not seen, and correcting themselves from the compiler's messages, they finished 65 of 71 texts; 61 of those decided every test case correctly. Writing it down does not make them judge better: working straight from the policy, the same models got every case right 71 times out of 72. What it buys is one answer whoever judges, clashes found before the rules are used, and a reason for every answer.
<!-- / -->

The method, every sentence and every result are in [docs/evidence.md](docs/evidence.md) (in Chinese), and can be run again at any time.

## How it works

- **It counts readings.** The parser is written from scratch and returns every analysis that makes sense instead of picking one by precedence, so an ambiguity cannot hide.
- **Two grammars, one meaning.** English and Chinese have a grammar each and share one logical form. Translation goes from meaning to words.
- **There is one answer.** The rules are stratified Datalog: they always finish, and the result does not depend on their order.
- **A clash is reported only after it has happened.** It works backwards to the conditions under which rules collide, solves the inequalities for concrete numbers, and runs that situation in the engine. Only what really collides there is reported.
- **No model decides what a text means.** The compiler does. Models help people write, and judge where the text says “You can judge whether …”.

Most of the checking is done by comparison. A small, separately written semantics is compared with the compiler on more than ten thousand combinations. The same thing said in a dozen ways, some 14,000 sentences, has to come out the same. Some 930,000 sentences and 80,000 sums were built in every way they can be bracketed, and none that can mean two things is accepted. The search for contradictions is compared with brute force.

## What it cannot do yet

- It reads easily, but writing it takes learning. It has been tried on models, not yet on people.
- “One meaning per sentence” is the result of checking and of being attacked, not a proof. After twenty-six rounds, every new way of attacking it still turns up one or two misreadings in a thousand sentences. Each went into the tests with its whole family, but what is left is not zero.
- Every contradiction it reports has happened in the engine. Silence does not prove there is none.
- It does not say tense and process, likelihood, belief or tone, and it cannot assert that “there is one” or that “one of the two is so”.
- Logic cannot settle what counts as *damaged*. Facts and judgement have to. `tractatus words` lists such words.
- English and Chinese only. Each further language needs a grammar of its own.

A sentence that is accepted and can still be read two ways is a bug: please [open an issue](https://github.com/JaspinXu/Tractatus/issues).

## Documents

| | |
|---|---|
| [docs/language.md](docs/language.md) | How to write it: seven short sections in English and Chinese, every example tested |
| [docs/design.md](docs/design.md) | Why it is built this way, what was not chosen and what it costs, and how it relates to ACE, Logical English and GF (in Chinese) |
| [docs/evidence.md](docs/evidence.md) | The experiments with real models: method, sentences, every result (in Chinese) |
| [docs/history.md](docs/history.md) | What each round did and which faults it found (in Chinese) |
