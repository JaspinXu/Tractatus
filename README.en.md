<h1 align="center"><img src="docs/media/logo.svg" width="28" alt=""> Tractatus</h1>

<p align="center"><b>A language that reads like speech, in which every sentence has exactly one meaning</b></p>

<p align="center"><a href="README.md">中文</a> | <b>English</b></p>

<p align="center"><a href="#1-who-is-that-at-the-door" title="Who is that at the door?"><img src="docs/media/door.webp" alt="A small robot in a red cap guards a door, holding up a square sign and a round one. Six customers wait in line: a crooner with a guitar, a pedlar with a spear and a shield, a barber with half his beard shaved off, a white horse, Socrates with a cup, and last a man carrying a ladder" width="100%"></a></p>

<p align="center">
<a href="https://jaspinxu.github.io/Tractatus/"><img src="https://img.shields.io/badge/try%20it-in%20your%20browser-ab3218?style=flat-square" alt="Try it in your browser"></a>
<a href="https://github.com/JaspinXu/Tractatus/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/JaspinXu/Tractatus/ci.yml?branch=main&amp;label=tests&amp;style=flat-square" alt="Tests"></a>
<a href="package.json"><img src="https://img.shields.io/badge/runtime%20dependencies-0-0b7f63?style=flat-square" alt="No runtime dependencies"></a>
<a href="#53-for-agents"><img src="https://img.shields.io/badge/MCP-server-c89b3c?logo=modelcontextprotocol&amp;logoColor=white&amp;style=flat-square" alt="MCP server"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-54645e?style=flat-square" alt="MIT license"></a>
</p>

> Cuius rei ideam mirabilem sane detexi. Hanc marginis amplitudo facile capit.
>
> "I have discovered a truly marvelous idea for this, which this margin is just wide enough to contain."

In 1921, Wittgenstein wrote in the Tractatus Logico-Philosophicus: "What can be said at all can be said clearly; and whereof one cannot speak thereof one must be silent." He imagined that language and the world share a single logical structure, so that every sentence pictures one definite state of affairs. Everyday language falls short of this. The same sentence can often mean several things.

For a hundred years, we have been patching the gap. Machines could not grasp what people meant, so we built intent recognition. People could not understand one another's languages, so we built translation. People and machines could not find common ground, so we built human–computer interaction. And people had to learn the machine's language, so we built programming. Large language models did not close the gap; they multiplied the patches. We feared they would misread us, so we invented prompt engineering. We feared they would search for the wrong thing, so we invented query rewriting. We feared they would carry a mistake all the way through, so we built agent harnesses with layer upon layer of clarification, validation and retries. These fields look unrelated, yet they all spring from the same fracture: what we say has never been quite the same as what we mean.

<p align="center"><img src="docs/media/crack.webp" alt="A long crack runs across a wall. Six people patch it, each in their own way: a sticking plaster, a plank, needle and thread, tape, a picture hung over it, a trowel of plaster. One person has put the tools down and looks through a magnifying glass at the place where it starts" width="100%"></p>

Some have tried to close it. Among the languages we have, the one best suited to the task is Lojban, the logical language. It is built on predicate logic: every sentence has exactly one grammatical parse, and a verb works like a function, with a place for who acts, on whom, and how. It proved that a language people can speak can also be parsed by a machine as exactly as a program. But it stops at grammar, and the meanings of its words can still be vague. Its vocabulary, too, has to be learned from scratch, and to this day few people use it fluently. Where it stops, we go on.

We want to close that fracture at its source, with a new language that has logic for its bones and familiar words for its skin. It reads like speech, but every sentence has exactly one meaning. Words are defined before they are used. Rules stay consistent with one another, and contradictions surface at once. A person writes it, and a machine can execute it without guessing. Render it in another language, and the meaning does not shift.

When that day comes, prompts will no longer need polishing, queries will no longer need rewriting, and agents will no longer need to second-guess and repair. To say a thing clearly will be to get it done. Intent recognition, translation, human–computer interaction and programming, along with every patch the age of large models has made for ambiguity, will dissolve into a single language. That is why we propose Tractatus.

---

## 1 Who is that at the door?

The doorkeeper is the Tractatus compiler: a sentence is let in when it has exactly one meaning. The six old customers waiting in the picture got these answers:

<!-- door-en -->
<table>
<tr>
<td width="104"><img src="docs/media/door-singer.webp" width="84" alt=""></td>
<td><b>The crooner</b> of “Everybody Loves Somebody”: Every person loves a person.<br>✗ <code>3.25</code> This sentence has 2 readings: the same one for all, or one each?</td>
</tr>
<tr>
<td width="104"><img src="docs/media/door-spear.webp" width="84" alt=""></td>
<td><b>The man with spears and shields</b>: Every spear that is ours pierces every shield. No spear pierces any shield that is ours.<br>⚡ These clash: the spear pierces the shield, and the spear does not pierce the shield.</td>
</tr>
<tr>
<td width="104"><img src="docs/media/door-barber.webp" width="84" alt=""></td>
<td><b>Figaro, Russell’s barber</b>, who shaves everyone who does not shave himself: For every villager, if the villager does not shave the villager, then Figaro shaves the villager.<br>✗ <code>3.332</code> “shave …” rests on its own denial. A sentence cannot speak about itself.</td>
</tr>
<tr>
<td width="104"><img src="docs/media/door-horse.webp" width="84" alt=""></td>
<td><b>Gongsun Long’s white horse</b>: A white horse is not a horse.<br>✗ <code>4.461</code> A white horse is always a horse, so this can never be true.</td>
</tr>
<tr>
<td width="104"><img src="docs/media/door-socrates.webp" width="84" alt=""></td>
<td><b>Socrates</b>: Every person is mortal. Socrates is a person. Is Socrates mortal?<br>✓ Yes.</td>
</tr>
<tr>
<td width="104"><img src="docs/media/door-ladder.webp" width="84" alt=""></td>
<td><b>The man with the ladder</b>: Whereof one cannot speak, thereof one must be silent.<br>✗ <code>5.4733</code> “Whereof” has not been given a meaning. Define a word before using it.</td>
</tr>
</table>
<!-- / -->

Only Socrates got in. The number after ✗ is a proposition of the *Tractatus Logico-Philosophicus*: whenever the compiler turns a sentence away, it cites one. The man with the ladder was stopped by something he wrote himself.

The answers are the compiler's own words, the longer ones abridged. [Open these sentences in the playground](https://jaspinxu.github.io/Tractatus/#door), change them, and see how many you can get in.

## 2 Three questions for you

<p align="center"><img src="docs/media/quiz.webp" alt="Six robots read the same notice; three hold up a square paddle, three a round one, and they stare at each other" width="100%"></p>

Three perfectly ordinary rules. Answer each one, then open it to see what six language models said, and what Tractatus says.

<!-- quiz-en -->
<details>
<summary><b>1. Reports are due biweekly.</b> Your last report was 10 days ago. Is this one on time?</summary>
<br>

🟩🟩🟩🟩🟩🟩🟩🟩🟩🟠🟠🟠🟠🟠🟠🟠🟠🟠

Six models, asked three times each: 9 said on time, 9 said late.

Tractatus does not guess. It answers with a question:

> “biweekly” is left out of this language: “biweekly” is twice a week to some and every two weeks to others. Write the number of days.

Once that is settled, it is one of these two:

- 🟩 If a report's gap is at most 14 days, then the report is on time.
- 🟠 If a report's gap is at most 4 days, then the report is on time.

</details>

<details>
<summary><b>2. Orders between 100 and 200 SGD are discounted.</b> Yours comes to exactly 200 SGD. Is it discounted?</summary>
<br>

🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟠🟠🟠🟠🟠🟠🟠🟠

Six models, asked three times each: 10 said discounted, 8 said not discounted.

Tractatus does not guess. It answers with a question:

> “between” is left out of this language: are the two ends included? Write “is at least 5 and is at most 10”.

Once that is settled, it is one of these two:

- 🟩 If an order's total is at least 100 SGD and the order's total is at most 200 SGD, then the order is discounted.
- 🟠 If an order's total is more than 100 SGD and the order's total is less than 200 SGD, then the order is discounted.

</details>

<details>
<summary><b>3. Claims filed by 31 March 2026 are valid.</b> You file on 31 March itself. Is it valid?</summary>
<br>

🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩

Six models, asked three times each: all 18 said valid. Put to the same models in Chinese, the same rule came out valid 5 times and not valid 13 times.

Tractatus does not guess. It answers with a question:

> “by” is left out of this language: does that day itself count? Write “is before …” or “is on or before …”.

Once that is settled, it is one of these two:

- 🟩 If a claim's filing date is on or before 2026-03-31, then the claim is valid.
- 🟠 If a claim's filing date is before 2026-03-31, then the claim is valid.

</details>
<!-- / -->

The same sentence splits its readers, and even one model changes its mind when asked again.

## 3 What it is

Tractatus is a **controlled natural language**, with a compiler that reads it and a runner that carries it out. Its words and sentence patterns are borrowed from English and Chinese, and only the part that has one meaning is let in. You can read it without learning it; writing it means keeping to its rules. It is for words that someone or something is going to act on, such as policies, limits and instructions for agents, not for everyday talk.

Hand it an ordinary notice about expenses, and every sentence comes back with a question in the margin ([open it in the playground](https://jaspinxu.github.io/Tractatus/#memo)):

<p align="center"><picture>
  <source media="(max-width: 600px)" srcset="docs/media/memo.en.phone.svg">
  <img src="docs/media/memo.en.svg" alt="A notice stamped SENT BACK. Should: a wish, an expectation or a duty? Around: how far off is still fine? Large: where is the line? Recent: it changes with the day the sentence is read. Within: does the last day count? Someone: a customer, an employee, a file, which kind is meant?" width="100%">
</picture></p>

Settle what the second and third sentences mean, and you get the text below. It defines its words, then states its rules, then describes the cases ([open it in the playground](https://jaspinxu.github.io/Tractatus/#expense)):

```tractatus new
An employee is a kind of thing. A claim is a kind of thing. SGD is a unit.
A claim has an amount in SGD. A claim can be pre-approved. An employee can approve a claim.

No employee may approve a claim, unless the claim's amount is at most 1000 SGD or the claim is pre-approved.

Ann and Bob are employees. C1, C2 and C3 are claims.
C1's amount is 1200 SGD. Ann approves C1.
Ann approves C2.
C3's amount is 3000 SGD. C3 is pre-approved. Bob approves C3.
```

Now a machine can check it. C2 has no amount, so nobody is accused and nobody is cleared; the missing number is named:

```console
$ tractatus check examples/expense-audit.tract
✗ Not as required: Ann approves C1.
     2.1   No employee may approve a claim, unless the claim's amount is at most 1000 SGD or the claim is pre-approved.

? Whether this is met cannot be told: C2's amount is not given.
     2.1   No employee may approve a claim, unless the claim's amount is at most 1000 SGD or the claim is pre-approved.

2 to settle
```

## 4 What it does

### 4.1 Rules that clash are found as you write them

<p align="center"><img src="docs/media/market.webp" alt="In a market, a pedlar stands on a crate with a spear raised in one hand and a round shield in the other. A little girl points at the spear and at the shield, and everybody looks at him" width="100%"></p>

In the *Han Feizi*, a Chinese book of the third century BC, a man sells both spears and shields. My spears pierce every shield, he says, and no spear pierces my shields. Somebody asks what happens when his spear meets his shield, and he has no answer. The Chinese word for *contradiction* is still 矛盾, spear and shield.

Type his two claims into the playground, and they clash the moment the second is finished. It even has two ways out for him. [Try it yourself](https://jaspinxu.github.io/Tractatus/#spear):

<p align="center"><a href="https://jaspinxu.github.io/Tractatus/#spear"><picture>
  <source media="(max-width: 600px)" srcset="docs/media/demo.phone.webp">
  <img src="docs/media/demo.webp" alt="The playground at work: two sales claims are typed in Chinese on the right while the English appears on the left; a red wire joins them, with the situation in which they clash; one click on “Let 2.2 win” adds “unless the shield is ours” to the first, and the contradiction is gone" width="100%">
</picture></a></p>

Policies are no different. There is not a single order yet, and it already says which rules will clash, in what situation, and what to change once you decide which one gives way:

<details>
<summary><b>A refund desk: two rules that say opposite things about the same order</b></summary>
<br>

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

[Open it in the playground](https://jaspinxu.github.io/Tractatus/#refund)

</details>

<details>
<summary><b>Investment limits: four rules, fine alone and fine in pairs, impossible together</b></summary>
<br>

Every fund must hold at least 60% in equities and at least 30% in bonds, a conservative fund at least 20% in cash, and the three must add up to the whole. No conservative fund can do it. The rules in this file are written in Chinese; the answer can still come in English:

```console
$ tractatus check examples/fund-draft.tract --lang en
⚡ 2.1, 2.2, 2.3 and 2.4 cannot all be met
…
     When  A fund is conservative, and the fund's size is 1 SGD.
…
```

[Open it in the playground](https://jaspinxu.github.io/Tractatus/#fund)

</details>

### 4.2 Two readings are listed, and you pick

<p align="center"><img src="docs/media/teapot.webp" alt="On the left three shoppers each hug a thing of their own: a teapot, a cactus, a guitar. On the right all three want the same teapot" width="100%"></p>

“Every customer likes a product”: is it the picture on the left, or the one on the right? The compiler counts the ways a sentence can be read, and does not accept one that has more than one:

```console
$ tractatus check examples/likes-draft.tract
✗ 2.1  examples/likes-draft.tract:10:1  3.25
     Every customer likes a product.
     This sentence has 2 readings: the same one for all, or one each? Say the one you mean:
       1  Every customer likes at least 1 product.
       2  There is a product that every customer likes.
…
```

### 4.3 Every answer can name its grounds

It names the sentences it follows from, or what is still missing:

```console
$ tractatus ask examples/refund.tract "Why is O2 not refundable?"
Nothing makes it so.
· Sentence 2.1 would need: O2's age is at most 30 days. But O2's age is 45 days.
· Sentence 2.2 would need: O2's customer is a member.
· Sentence 2.3 would need: O2 is damaged.
```

### 4.4 Give it tools, and it does what the text says

<p align="center"><img src="docs/media/run.webp" alt="A small robot works down a scroll, ticking what is done and raising a hand to ask what it cannot know" width="100%"></p>

The text says what can be looked up, what has to be judged and what can be done. This one decides whether code changes may be merged: it asks what has to be asked, looks up what can be looked up, merges one change and asks the author about the other. While any two rules still contradict each other, it does not start.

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

### 4.5 In another language, the meaning stays the same

<p align="center"><picture>
  <source media="(max-width: 600px)" srcset="docs/media/same.phone.svg">
  <img src="docs/media/same.svg" alt="Three sentences, English on the left and Chinese on the right; the small squares on the post between them are the fingerprint they share, and the beams carry the logical form they share" width="100%">
</picture></p>

Left and right are two skins of one sentence. The beam is the skeleton they share, and the small squares are a fingerprint computed from the meaning. Which word stands for which is said by the author in the definitions (`An order is a kind of thing. = 订单是一种事物。`), and the grammar does the rest. Every translation is read back, and only given if its fingerprint matches. One text can also mix the two languages.

## 5 Put it to use

### 5.1 What it is for

- **Policies and risk rules:** loan screening, investment limits, refunds, expenses, access. You know which rules contradict each other before they go live, and every decision can name its sentence, which makes review and audit easier.
- **Instructions for agents:** what it may do, what it must ask about first, what it must never do, in words it does not have to guess at. If something is unclear, it does not start.
- **Documents that must agree in two languages:** terms, internal rules, product rules. Write one; the other is translated from it and checked, so the two never drift apart.
- **Requirements and acceptance:** the examples written into the text (“Is O1 refundable? Yes.”) are checked every time.

### 5.2 Install

To try it, open the [playground](https://jaspinxu.github.io/Tractatus/); there is nothing to install. What you write stays in your own browser.

For the command line, or for agents, you need Node 22.18 or later:

```bash
git clone https://github.com/JaspinXu/Tractatus.git
cd Tractatus
npm install      # also builds it; dist/tractatus.html is the playground, and works offline
npm link         # makes the tractatus command available
```

<details>
<summary><b>Five commands</b></summary>
<br>

| Command | What it does |
|---|---|
| `tractatus check FILE` | Reads it: unclear sentences, rules that contradict each other, requirements not met, and answers to the questions in the text |
| `tractatus ask FILE "Question?"` | One more question, in English or Chinese; start with “Why” to get the proof |
| `tractatus say FILE --in zh` | The whole text in the other language; `--in logic` shows the bones |
| `tractatus run FILE --tools T.mjs` | Carries it out; with `--dry` it only lists what is to be done |
| `tractatus words FILE` | Where the meaning of each word comes from, and which ones someone has to judge |

</details>

### 5.3 For agents

`claude mcp add tractatus -- tractatus mcp` connects the MCP server. Or put [`skills/tractatus`](skills/tractatus/SKILL.md) in the skills folder: the agent then writes Tractatus, and corrects itself from the compiler's messages.

## 6 Why believe it?

### 6.1 Tried on real models

<p align="center"><picture>
  <source media="(max-width: 600px)" srcset="docs/media/split.en.phone.svg">
  <img src="docs/media/split.en.svg" alt="How each model read each rule: a jumble where it is written the ordinary way, even rows where it is said in Tractatus" width="100%">
</picture></p>

<!-- sum-en -->
- **Ordinary wording is read in different ways.** Six models read each rule three times: 10 of 19 rules in English and 7 of 16 in Chinese were read in more than one way. When the same model met the same rule in the other language, its reading changed 27 times out of 96.
- **Said in Tractatus, it is read one way.** With no introduction to the language, 1254 of 1260 readings were right (99.5%).
- **Vagueness costs money.** On these ambiguous wordings the models wrote 7 to 11 times as many tokens, all of the difference being hidden thinking (on the three models that report their usage).
- **Models can write it, too.** Given one page of instructions and six policies they had not seen, and correcting themselves from the compiler's messages, they finished 65 of 71 texts (one more run broke off), and 61 of those decided every test case correctly. Writing it down does not make them judge better: working straight from the policy, they got every case right 71 times out of 72. What it buys is one answer whoever judges, clashes found beforehand, and a reason for every answer.
<!-- / -->

The other rules were read alike by every model. The method, every sentence and every result are in [docs/evidence.md](docs/evidence.md) (in Chinese), and can be run again at any time.

### 6.2 How it works

<p align="center"><picture>
  <source media="(max-width: 600px)" srcset="docs/media/flow.en.phone.svg">
  <img src="docs/media/flow.en.svg" alt="A sentence comes in, and the ways it can be read are counted. None: it says which word is unclear. Two or more: it lists them and asks you to pick. Exactly one: it goes through the door, to be translated, checked for contradictions, answered from and carried out" width="100%">
</picture></p>

- **An ambiguity cannot hide.** The parser is written from scratch and returns every analysis that makes sense, instead of picking one by precedence. The two readings of the teapot sentence differ only in the order of two signs: `∀c ∃p like(c, p)` is one each, `∃p ∀c like(c, p)` is the same one for all.
- **No model decides what a text means.** The compiler does. Models help people write, and judge where the text says “You can judge whether …”.
- **The compiler is checked by comparison.** A small, separately written semantics is compared with it on more than ten thousand combinations. The same thing said in a dozen ways, some 14,000 sentences, has to come out the same. Some 930,000 sentences and 80,000 arithmetic expressions were tried in every way they can be bracketed, and none that can mean two things is accepted. The search for contradictions is compared with brute force over small worlds.

## 7 Whereof one cannot speak, thereof one must be silent

<p align="center"><img src="docs/media/silence.webp" alt="Wide empty ground, a ladder thrown aside. The man who carried it and the small robot in the red cap sit side by side on top of a wall, each with a finger on the lips; far off a white horse sleeps standing up" width="100%"></p>

- **“One meaning per sentence” is the outcome of testing and of hunting for counterexamples, not a proof.** After twenty-six rounds, every new way of hunting still turns up one or two misreadings in a thousand sentences. Each went into the tests together with its whole family, but what is left is not zero.
- **No clash reported does not mean there is none.** Every one that is reported comes with a situation in which it really happened.
- **Writing it takes learning.** It has been tried on models, not yet on people.
- It cannot express tense or process, likelihood, belief or tone, and it cannot assert that “there is one” or that “one of the two is so”.
- Logic cannot settle what counts as *damaged*. Facts and judgement have to. `tractatus words` lists such words.
- English and Chinese only. Each further language needs a grammar of its own.

A sentence that is accepted and can still be read two ways is a bug: please [open an issue](https://github.com/JaspinXu/Tractatus/issues).

---

| Documents | |
|---|---|
| [docs/language.md](docs/language.md) | How to write it: seven short sections in English and Chinese, every example tested |
| [docs/design.md](docs/design.md) | Why it is built this way, what was not chosen and what it costs, which propositions of the *Tractatus* it cites, and earlier work (in Chinese) |
| [docs/evidence.md](docs/evidence.md) | The experiments with real models: method, sentences, every result (in Chinese) |
| [docs/history.md](docs/history.md) | What each round did and which faults it found (in Chinese) |

The code is open under the [MIT](LICENSE) license. The playground uses the typeface Jost, under the [SIL OFL 1.1](site/jost-OFL.txt).
