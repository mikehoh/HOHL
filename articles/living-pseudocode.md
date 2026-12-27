# Living Pseudocode: A Different Approach to AI-Assisted Software Development

AI made writing code cheaper. Perhaps it’s time to rethink what we should actually write.

I have been using AI coding tools the same way most of us do. I describe a task in a chat, the model writes TypeScript or Python or a Vue component, I read the diff, I fix the parts that missed the point, and then the chat slowly disappears. A week later the only durable artifact is the code. The intent that produced it is gone.

That workflow is useful. It is also a strange place to stop. If generating syntax is getting cheaper, the scarce thing is a clear, reviewable account of what the program is supposed to do, which decisions were made when the first description was incomplete, and how those decisions should survive the next change.

HOHL is my attempt to put that account in the repository.

HOHL stands for Human-Oriented High-level Language. The name also comes from my surname, Hohlovich. The project is a small CLI, MIT-licensed, currently at 0.3.0. I am presenting it with a question:

**What if code wasn’t the source of truth anymore?**

Many tools can already turn a sentence into code. The more interesting change is the object of development. The specification becomes the main artifact. It keeps intent, decisions, and the links between parts of the system. Code becomes the executable representation of that specification.

## The problem with AI-assisted development

The usual story is that AI writes code faster. That is true, and it is not the part that bothers me most.

What bothers me is where the real description of the program lives.

- **Context lives in chats and then fades.** The product rule, the exception, the reason a field is optional - these often exist in a conversation that nobody will reopen.
- **Business rules have to be explained again.** Change one discount rule and you restate the cart, the customer tiers, the promo code, and the rounding, because the model, or the next person, no longer has the original brief.
- **One requirement can touch many files.** The behavior may be a single sentence. The implementation may be a component, a store, a test, and a CSS rule. Reviewing the diff is not the same as reviewing the requirement.
- **The same logic drifts across languages.** A TypeScript module and a Python service can start from the same rule and silently diverge.
- **Code records an implementation.** It does not always record the original intent. A reader can see *how* `calculateOrderTotal` works and still not see which product decisions were never written down.

Specifications, comments, tickets, and design docs have always tried to hold intent. Most of these artifacts sit beside the program. They do not participate in building it. So they go stale, and the code becomes the only thing anyone trusts.

AI sharpened that split. We now have a machine that can turn a paragraph into a module. We still treat the paragraph as disposable and the module as permanent.

## What if we could describe software differently?

HOHL is a place to keep the description that a person is actually willing to write.

A `.hohl` file has no required grammar. It can be ordinary language, a private notation, or something that already looks like a program. The author chooses the form that is natural for the decision being recorded. HOHL is a durable layer between that intent and the generated code: a specification that can be checked, locked, linked to other specifications, rebuilt, and kept in git.

This is a complete HOHL file from the repository, `examples/01_fibonacci.hohl`:

```text
function fibonacci(x):
  return the x-th fibonacci number
  for negative or non-integer x -> return 0

a = fibonacci(5)
b = a as string
c = replace every "5" in b with "9"

print a, b, c
```

There is no Fibonacci formula here. There is a result, an edge case, and a small script around it. Someone who thinks in invented functions can write this. Someone who thinks in sentences can write the same task as prose. Both are valid HOHL, because HOHL asks the author to say what the program should do.

A business rule can stay just as plain. This is `examples/02_discount_rules.hohl`:

```text
calculate order total from cart items, customer tier, and optional promo code

items have price and quantity (ignore invalid or zero-quantity items)

discounts:
  - standard customer: 0%
  - silver customer: 5%
  - gold customer: 12%
  - promo code "SAVE10": extra 15% off if the original subtotal is at least 100

rules:
  apply the customer tier discount to the subtotal first
  then apply the promo discount to the price after the tier discount
  the promo threshold uses the original subtotal, before any discount
  if the combined discount would exceed 25% of the original subtotal, use 25%
  final total can never be negative
  round the returned money values to 2 decimals

return subtotal, discountAmount, and finalTotal
```

If that rule changes, I want to change this file.

HOHL is not the first take on this idea. GitHub's [Spec Kit](https://github.com/github/spec-kit) already asks clarifying questions and writes the answers back into the spec. [CodeSpeak](https://codespeak.dev/docs/programming-system/spec-driven-evolution) goes further: you maintain the spec, not the code. GitHub Next explored a related idea in [SpecLang](https://githubnext.com/projects/speclang/). What I am exploring is a particular combination: no required format, a check before the build, and answers kept in a lockfile next to the spec.

## How HOHL works

The loop is deliberately small.

```text
Human intent
     |
     v
  *.hohl
     |
     v
  hohl check
     |
     v
  *.hohl.lock.json
     |
     v
  hohl build
     |
     v
 Generated code + tests
     |
     v
 Existing development tools
 (Vite, Node, etc.)
```

You write the spec. `hohl check` reads it, looks for missing decisions, and asks about them. Answers are saved next to the spec in `*.hohl.lock.json`, which is meant to live in git with the spec. `hohl build` uses the spec, the locked decisions, the project config, and the contracts of any referenced specs. It generates ordinary source and tests for a target, then runs those tests. Those tests are written by the same model, in the same request as the code. The lockfile records the questions, the answers, and a hash of the spec. It does not record the generated code or the model that wrote it. A later build can produce a different implementation from the same spec and the same answers.

The target is a project choice. The same kind of spec can become TypeScript, Python, Vue, React, or framework-free web files. `hohl.config.json` records the stack: framework, styling, output folders. After `hohl build`, a frontend is still a frontend. In the TODO example, generated files land in `frontend/src/generated`, a thin shell mounts them, and `npm run dev` or `vite build` does what Vite always does. `hohl watch` can rebuild a spec, and specs that depend on it, when a file changes. Vite can keep doing HMR in a separate process.

Check and build both use a model. Today that can be Claude, Codex, Gemini, Ollama, or an OpenAI-compatible API. Tomorrow it can be a different model. The model reviews the spec, and later it writes the target code. The `.hohl` files and the locked decisions stay in the repository whichever model does the work. Changing the provider does not move the specification.

HOHL’s job is the surrounding discipline: ask before generating, keep the answers, pass contracts between specs, generate tests that are supposed to cover the stated rules, and leave the result as normal files a developer can read.

The check step is the part I care about more than the generation itself. Free-form language is useful because people will actually write it. It is also incomplete by nature. `examples/multifile/expiry_check.hohl` says that an item is expired if the expiry date is before now, and expiring soon if it falls within the next five days. It does not say what happens when the expiry date equals now, or whether the fifth day is included.

![hohl check asks about the expiry boundary and records the answer](images/hohl-check.png)

*The questions and answers recorded for `expiry_check.hohl`, shown in the CLI prompt format. A later build sees the same decisions.*

The answers can be short, but they have to settle the question. And they are no longer trapped in a chat.

## Living pseudocode

I call `.hohl` files living pseudocode because they are doing more than explaining the program after the fact.

Ordinary documentation describes a system that already exists somewhere else. If the system changes and the document does not, the document becomes a historical note. Living pseudocode is closer to the thing you edit when the product changes.

A `.hohl` spec:

- **Changes with the product.** The file you revise is the intent, not a generated implementation that happened to encode it.
- **Holds concrete decisions.** Locked answers sit beside the spec. A later reader can see both the original wording and the edge cases that wording did not cover.
- **Participates in generation.** `hohl build` reads the spec and the lockfile. The text is an input to the program, not a comment about the program.
- **Links to other specs.** One file can say `use isInStock from medicine.hohl`. After the referenced module is built, `.hohl-index.json` records its exports, a compact contract, dependencies, and generated paths. The next spec receives that contract instead of a pile of source.
- **Can be checked and rebuilt.** Run `hohl check` again after editing, build warns if the spec has changed since the last check. `hohl watch` repeats the build when a spec is saved.

Documentation can be ignored. A living spec is the thing the build is looking at.

The generated code remains real code. You can open it, debug it, and run it with the tools you already use. Hand-written code belongs outside that output: the app shell, the Vite config, and any file the build does not own. `hohl build` rewrites the generated files. In the TODO example the committed generated files are a runnable snapshot. When a rule or a layout should change, the intended edit is in the `.hohl` file, followed by a rebuild.

## From a simple function to an entire application

I wanted the same idea to work at more than one scale. HOHL lets you start coarse and add structure when you want more control.

**A single result.** Fibonacci is the smallest version: name the behavior, name one edge case, and ask for a short script around it. The spec describes the outcome. It does not prescribe the loop.

**A business rule.** Discount rules are the next step. The interesting content is the tiers, the promo condition, the order of the discounts, the cap, and the rounding. A product person can read that file. The same spec can be built as TypeScript or Python. The rule stays in one place, the language is a target. One spec does not by itself prove that the two implementations behave the same. That still needs shared tests.

**A small application.** The TODO example can start from a few sentences in `examples/todo/hohl/app.hohl`:

```text
A simple TODO list for one person.

The user can add a task, mark it done, delete it, and filter the list.
Tasks stay after reload.
The screen should stay usable on a phone.
```

That is enough to state the product. It is not enough if you want to control the data shape, the storage key, the row layout, and the design tokens separately.

**A structured application.** The same TODO project then splits the intent:

![TODO project structure with hohl specs and generated frontend files](images/todo-structure.png)

*The TODO example. The `.hohl` files hold the product description. The generated files are what the Vue app runs.*

- `design/design_system.hohl` holds shared colors, radius, and spacing.
- `entities/todo.hohl` describes the task, creation, toggling, and filtering.
- `features/todo_list.hohl` describes in-memory state and local storage under `"hohl.todo"`.
- `ui/todo_item.hohl` and `ui/todo_app.hohl` describe the row and the page, including the empty state and the stacked form on a narrow screen.

The entity spec still looks like a note a person might write:

```text
Todo:
  id: string
  title: non-empty text
  done: boolean
  createdAt: ISO date string

createTodo(title, now):
  trim the title
  reject empty titles
  done starts as false
```

The UI spec can stay just as plain, and the build still produces an ordinary Vue component:

![todo_item.hohl beside the generated Vue component](images/spec-and-vue.png)

*`ui/todo_item.hohl` and the generated `todo_item.vue`. The spec names the layout, the events, and the design tokens. The component is ordinary Vue. The UI tests in this example read the generated source and look for the expected strings.*

`hohl.config.json` chooses Vue and CSS for this example. Specs under `ui/` build to Vue components. The other specs build to TypeScript. Design tokens are linked into the other specs in the same root, so a card is asked to reuse the shared surface and radius.

The same repository also has smaller logic files for CSV summaries, password checks, rate limiting, and working-time schedules. The unit of work can be a function, a rule, or an application surface. Structure is optional until the project needs it.

## What HOHL is not

This section matters because the idea is easy to misread.

HOHL is not a replacement for TypeScript or Python. Those languages are still where the running program lives. Generated code should be inspectable, testable, and, when the work is low-level or performance-critical, sometimes written by hand in files outside the generated output.

HOHL is not a replacement for Vue or React. A UI spec describes what a screen should do and how it should behave. The project config decides which component model the build should produce.

HOHL is not a replacement for Vite. Vite still serves and bundles the app once the source files exist.

HOHL is not an attempt to make every programmer write in English. The Fibonacci example is already a private notation. Russian or English prose, arrows, and invented function names are all acceptable if they are clear to the people who will review them. The check step is asked to put its questions in the language of the spec.

HOHL is not a thin shell around an LLM. A model is part of the current implementation, both for finding ambiguities and for writing target code. The project is the layer around that model: free-form specs, a check before generation, locked decisions, contracts between files, generated tests, and output that existing tools can consume. If the only artifact were a chat transcript, HOHL would have missed its own point.

It is also a poor fit for a one-off throwaway prompt. If the result will be discarded and nobody needs to revisit the decision, a chat is enough. Living pseudocode earns its place when the intent should still be readable after the first generation.

## The bigger idea

I do not think the profession is about to stop needing people who understand systems. I do think the center of the work may move.

For a long time, writing software meant writing syntax carefully enough that a compiler, and later a teammate, could recover the intent. AI makes the syntax cheaper to produce. It does not make the intent cheaper to get right. Someone still has to decide what happens at the boundary, what the product refuses to do, how two modules are allowed to depend on each other, and which visual rules are shared rather than invented on each screen.

HOHL is one attempt to keep that specification in the repository and generate the code from it. The current version is small. It can check a spec, store answers, generate code and tests for a few targets, link specs through contracts, and drive a simple Vue TODO app. It cannot promise that a model will never misunderstand a sentence. It cannot replace review. A generated module still has to earn trust the way any other module does: by being read, tested, and corrected.

What I want to keep exploring is the layer itself. Better checks. Clearer contracts. Specs that stay readable as a project grows from one file into entities, features, UI, and design. A workflow where changing a requirement starts with the sentence that states the requirement. The model that carries out the build can change. The specification should still be there.

AI made writing code cheaper. Perhaps it’s time to rethink what we should actually write.

If you want to look at the project, the repository is [github.com/mikehoh/HOHL](https://github.com/mikehoh/HOHL). The examples above are in the repo: Fibonacci, discount rules, the linked medicine specs, and the TODO app.
