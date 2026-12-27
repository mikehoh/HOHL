# HOHL — Human-Oriented High-level Language

**HOHL** (*Human-Oriented High-level Language*) is a zero-dependency, language-agnostic CLI for **Spec-Driven Development**.

**HOHL** lets you write a program or a whole project in any language and syntax that feels logical to you. That can be ordinary human language, or something that already looks like a program in a notation you invented. You express the intent your way, and HOHL turns it into a working program.

```text
function fibonacci(x):
  return the x-th fibonacci number
  for negative or non-integer x -> return 0
```

See [`examples/01_fibonacci.hohl`](examples/01_fibonacci.hohl). A short note in plain language works the same way. Later you can split files, add design tokens, UI contracts, and stack details if you want more control.

You write free-form living pseudocode (`*.hohl`) with no rigid syntax rules. `hohl` finds ambiguities before code generation, locks your decisions in git, builds clean target code plus automated tests, and runs them.

HOHL stores intent. The project config chooses the stack. The model writes ordinary TypeScript, Python, Vue, React, or HTML. Tools such as Vite still run and bundle the app.

```text
*.hohl (living pseudocode)
   -> hohl check   (surfaces missing edge cases & saves answers to *.hohl.lock.json)
   -> hohl build   (generates target code + tests, runs tests, updates .hohl-index.json)
   -> hohl watch   (rebuilds on save)
   -> vite / node  (runs or bundles the generated app, when you have a frontend)
```

Full guides: **[docs/](docs/README.md)**.

## Why HOHL?

Modern AI coding assistants often turn development into ephemeral chat threads:
- decisions about edge cases disappear in chat history;
- changing one rule means re-explaining context or reading giant diffs;
- copying business logic across languages creates silent drift.

HOHL keeps the **intent and decisions** as the source of truth in your repository, while letting AI handle syntax, boilerplate, and test wiring.

## Who It Is For

HOHL is a way to express a program however you want: prose, pseudocode, or a made-up language that is clear to you. Add structure only when you need it.

**Great fit for:**
- **Anyone who wants to write in their own words** — a founder, analyst, PM, or domain expert can use ordinary language.
- **People who already think in code-like notes** — invented functions, arrows, and steps are welcome, as in `01_fibonacci.hohl`.
- **People who want a first working version quickly** — one or a few `.hohl` files are enough; HOHL asks about missing decisions.
- **Developers who want control without chat chaos** — keep readable specs and locked edge-case decisions versioned in git.
- **Engineers collaborating with domain experts / PMs** — review business rules in plain language instead of boilerplate code.
- **Multi-language and UI work** — one set of specs can target TypeScript, Python, Vue, React, or framework-free web files.
- **Web apps as a system** — design tokens, UI contracts, domain logic, and pages stay linked through `.hohl-index.json`.

**Start here, depending on how you like to write:**
- a program in your own notation: [`examples/01_fibonacci.hohl`](examples/01_fibonacci.hohl)
- one task in plain language: [`examples/02_discount_rules.hohl`](examples/02_discount_rules.hohl)
- a small app in plain language: [`examples/todo`](examples/todo) (`hohl/app.hohl` is the coarse description)
- more control over files, UI, and styles: the same [`examples/todo`](examples/todo) with `entities/`, `features/`, `ui/`, and `design/`

You can begin coarse and split the spec later. See [docs/examples.md](docs/examples.md).

**Less suitable when:**
- you only need a one-off throwaway prompt
- you want HOHL to replace Vue, React, CSS, Figma, or Vite
- the work is low-level performance-critical code where hand-written syntax is more precise

## Installation

Requires **Node.js >= 22.0.0**.

```bash
npm install -g github:mikehoh/HOHL
```

Or from a clone:

```bash
git clone https://github.com/mikehoh/HOHL.git
cd HOHL
npm link
```

## Quick Start

```bash
hohl doctor          # optional: see the detected AI provider
hohl setup           # optional: save a global provider or API key
hohl init            # create config, spec folders, design system, optional frontend shell
```

`setup` is about this machine. `init` is about one project. If a local agent is already detected, you can start with `init`.

Then write a spec however it feels natural and build it:

```bash
hohl check examples/01_fibonacci.hohl
hohl build examples/01_fibonacci.hohl
hohl watch examples/01_fibonacci.hohl
```

The same flow works for a plain-language file such as [`examples/02_discount_rules.hohl`](examples/02_discount_rules.hohl). File layout, components, and styles are optional.

A complete TODO frontend lives in [`examples/todo`](examples/todo). Details: [docs/getting-started.md](docs/getting-started.md), [docs/examples.md](docs/examples.md), [docs/web-apps.md](docs/web-apps.md).

## CLI Reference

```text
hohl <file.hohl> [options]            Shorthand for `hohl build`
hohl check <file.hohl|dir> [options]  Find ambiguities and save answers to *.hohl.lock.json
hohl build <file.hohl|dir> [options]  Generate target code + tests and run tests
hohl watch <file.hohl|dir>            Rebuild a spec, or a folder of specs, on change
hohl init                             Scaffold config, folders, and design_system.hohl
hohl setup                            Interactive global config (~/.config/hohl/config.json)
hohl doctor                           Show detected local agents and active provider
```

`--target ts|python|vue|react|web`

`hohl build` generates source and runs HOHL tests. A production frontend bundle is still `vite build` or `npm run build`.

See [docs/cli.md](docs/cli.md).

## Project Configuration

`hohl.config.json` can set spec root, output folders, and the web stack:

```json
{
  "project": "todo",
  "root": "./hohl",
  "defaultTarget": "vue",
  "frontend": {
    "framework": "vue",
    "language": "typescript",
    "styling": "css",
    "bundler": "vite",
    "outDir": "./frontend/src/generated"
  }
}
```

See [docs/configuration.md](docs/configuration.md).

## Examples

Write in whatever form is natural to you, with as little or as much structure as you like:

| Style | Example | What you write |
| --- | --- | --- |
| Your own notation | [`examples/01_fibonacci.hohl`](examples/01_fibonacci.hohl) | Functions, steps, and printouts that look like a small program |
| One task | [`examples/02_discount_rules.hohl`](examples/02_discount_rules.hohl) | The result and the rules, in one file |
| Small app | [`examples/todo/hohl/app.hohl`](examples/todo/hohl/app.hohl) | What the product should do |
| More control | [`examples/todo`](examples/todo) | Separate files for data, actions, UI, and design |

```bash
cd examples/todo/frontend
npm install
npm run dev
```

The TODO frontend keeps `package.json` and source files. Lockfiles and `node_modules` stay local.

## Environment Variables

See [`.env.example`](.env.example).

## Adding a New Target

Create `src/targets/<name>.ts` implementing `TargetAdapter` and register it in `src/targets/index.ts`.

## Running Tests

```bash
npm test
```

## Origin of the Name

Named after the author's surname (**Hohl**ovich) — and expanded as **H**uman-**O**riented **H**igh-level **L**anguage.

## License

[MIT](LICENSE)
