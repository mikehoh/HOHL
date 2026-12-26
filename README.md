# HOHL — Human-Oriented High-level Language

**HOHL** (*Human-Oriented High-level Language*) is a zero-dependency, language-agnostic CLI for **Spec-Driven Development**.

You write *what* a program should do in free-form living pseudocode (`*.hohl`) using any human language and no rigid syntax rules. `hohl` finds ambiguities before code generation, locks your decisions in git, builds clean target code plus automated tests, and runs them.

```text
*.hohl (living pseudocode)
   -> hohl check   (surfaces missing edge cases & saves answers to *.hohl.lock.json)
   -> hohl build   (generates target code + tests, runs tests, updates .hohl-index.json)
   -> hohl watch   (rebuilds and re-tests automatically on every save)
```

## Why HOHL?

Modern AI coding assistants often turn development into ephemeral chat threads:
- decisions about edge cases disappear in chat history;
- changing one rule means re-explaining context or reading giant diffs;
- copying business logic across languages creates silent drift.

HOHL keeps the **intent and decisions** as the source of truth in your repository, while letting AI handle syntax, boilerplate, and test wiring.

## Who It Is For

**Great fit for:**
- **Developers who want control without chat chaos** — keep readable specs and locked edge-case decisions versioned in git.
- **Engineers collaborating with domain experts / PMs** — review business rules (pricing, validation, scheduling, inventory) in plain language instead of boilerplate code.
- **Multi-language logic** — maintain one spec and locked decision file, compile to TypeScript (`node:test`) or Python (`unittest`) out of the box.

**Not meant for:**
- One-off throwaway prompts (a regular chat is faster).
- Low-level performance-critical code where hand-written syntax is more precise.
- Replacing every file in a huge codebase — HOHL works best as a clean layer for domain models, business rules, and utilities alongside normal code.

## Key Features

- **No rigid syntax, no language lock-in** — write `.hohl` specs in English, Russian, Spanish, Hebrew, mixed pseudocode, or bullet points. `hohl` responds in the same language as the spec.
- **Zero external dependencies** — runs directly on Node.js 22+ (`fetch`, `node:test`, `--experimental-strip-types`).
- **Auto-detects installed local agents** — use `claude`, `codex`, `gemini`, `agy`, or local `ollama` without manually copying `.env` files, or configure an OpenAI-compatible API key globally.
- **Non-strict multi-file linking** — reference other specs naturally (e.g. `use Medicine and isInStock from medicine.hohl` or just `isInStock(item)`). A local `.hohl-index.json` tracks exported symbols and compact contracts so only relevant signatures are sent to the LLM.

## Installation

Requires **Node.js >= 22.0.0**.

From GitHub:

```bash
npm install -g github:mikehoh/hohl
```

Or locally from a cloned repo:

```bash
git clone https://github.com/mikehoh/hohl.git
cd hohl
npm link
```

## Quick Start

### 1. Check detected AI providers (optional)

```bash
hohl doctor
```

### 2. Choose a default provider globally (optional)

Saves once to `~/.config/hohl/config.json` so `hohl` works from any folder:

```bash
hohl setup
```

When no provider is explicitly configured, `hohl` auto-detects in this order:
1. `HOHL_API_KEY` (shell environment or local `.env`)
2. Installed agent CLI (`claude` -> `codex` -> `gemini` -> `agy`)
3. Local `ollama` (`http://localhost:11434/v1`)

### 3. Write a spec and run HOHL

```bash
# 1. Surface ambiguities and lock answers in examples/02_discount_rules.hohl.lock.json
hohl check examples/02_discount_rules.hohl

# 2. Build TypeScript or Python code + tests and execute them
hohl examples/02_discount_rules.hohl
hohl build examples/02_discount_rules.hohl --target python
# (shorthand without subcommand runs `hohl build` with defaultTarget)

# 3. Rebuild and re-run tests automatically on every save
hohl watch examples/02_discount_rules.hohl
```

Output is written to `build/ts/` or `build/python/` (configurable via `hohl.config.json` or `--out`).

## CLI Reference

```text
hohl <file.hohl> [options]        Shorthand for `hohl build`
hohl check <file.hohl> [options]  Find ambiguities and save answers to *.hohl.lock.json
hohl build <file.hohl> [options]  Generate target code + tests and run tests
hohl watch <file.hohl> [options]  Watch spec file and rebuild on change
hohl setup                        Interactive global config (~/.config/hohl/config.json)
hohl doctor                       Show detected local agents and active provider
```

Common flags:
- `--target ts|python` — target backend (TypeScript via `node:test`, Python via `unittest`). Target priority: `--target` flag > `defaultTarget` in `hohl.config.json` > `ts`.
  - Shorthand examples: `hohl script.hohl --target python`, `hohl script.hohl --target ts`.
- `--root <dir>` — project root directory used for `.hohl-index.json` and relative output paths.
- `--out <dir>` — custom output directory.
- `--provider <auto|claude|codex|gemini|agy|ollama|api>` — override provider for a single run.
- `--dry-run` — preview `check` questions without writing a lock file.
- `--no-test` — skip running generated tests after `build`.

## Project Configuration (`hohl.config.json`)

If your `.hohl` specs live in one folder and generated code should go somewhere else (for example, into a sibling `frontend/` or `backend/` directory), place a `hohl.config.json` file in your project root:

```json
{
  "root": "./hohl",
  "defaultTarget": "ts",
  "targets": {
    "ts": { "outDir": "./frontend/src/generated" },
    "python": { "outDir": "./backend/app/generated" }
  }
}
```

How it works:
- `hohl` walks upward from the spec file's directory to find the nearest `hohl.config.json`, so you can run `hohl hohl/expiry_check.hohl` from any folder inside the project.
- Relative paths inside `hohl.config.json` (`root` and `targets.<id>.outDir`) are resolved relative to the folder containing `hohl.config.json`.
- `.hohl-index.json` is stored inside the resolved `root` directory, and subfolder structure inside `root` is preserved under `outDir`.
- CLI flags (`--root`, `--out`, `--target`) always override values from `hohl.config.json`.

## Multi-file Linking (Non-Strict)

You do not need special import syntax. Reference other modules naturally in any `.hohl` file:

```text
use Medicine and isInStock from medicine.hohl
```

Build the referenced module first, then build the consumer with `--root`:

```bash
hohl build examples/multifile/medicine.hohl --root examples/multifile
hohl build examples/multifile/expiry_check.hohl --root examples/multifile
```

`hohl` writes compact exported contracts to `examples/multifile/.hohl-index.json` and passes only the matching contracts and exact relative import paths to the LLM. If two files export the same symbol name, `hohl check` asks which one you meant.

## Examples

| File | What it demonstrates |
| --- | --- |
| [`examples/01_fibonacci.hohl`](examples/01_fibonacci.hohl) | Describing *what* to compute without remembering the formula |
| [`examples/02_discount_rules.hohl`](examples/02_discount_rules.hohl) | Business pricing rules, tiers, promo codes, caps, rounding |
| [`examples/03_csv_summary.hohl`](examples/03_csv_summary.hohl) | Data parsing, normalization, grouping, and skipped-row counting |
| [`examples/04_password_check.hohl`](examples/04_password_check.hohl) | Input validation returning structured score and failure reasons |
| [`examples/05_rate_limiter.hohl`](examples/05_rate_limiter.hohl) | Stateful sliding-window logic with deterministic time (`now`) |
| [`examples/06_next_working_time.hohl`](examples/06_next_working_time.hohl) | Calendar/date scheduling across working hours and weekends |
| [`examples/multifile/medicine.hohl`](examples/multifile/medicine.hohl) | Reusable domain model and stock helper (module 1 of 2) |
| [`examples/multifile/expiry_check.hohl`](examples/multifile/expiry_check.hohl) | Non-strict linking against `medicine.hohl` (module 2 of 2) |

## Environment Variables (Optional API Mode)

See [`.env.example`](.env.example):
- `HOHL_API_KEY` — API key for any OpenAI-compatible provider (OpenAI, OpenRouter, Gemini OpenAI-compat, etc.)
- `HOHL_BASE_URL` — endpoint URL (default: `https://api.openai.com/v1`)
- `HOHL_MODEL` — model name (default: `gpt-4.1-mini`)

- `HOHL_PYTHON` — custom Python executable for `--target python` (default: `python3`)

## Adding a New Target

Create `src/targets/<name>.ts` implementing `TargetAdapter` (see `src/targets/ts.ts` and `src/targets/python.ts`) and register it in `src/targets/index.ts`.

## Running Tests

```bash
npm test
```

## Origin of the Name

Named after the author's surname (**Hohl**ovich) — and expanded as **H**uman-**O**riented **H**igh-level **L**anguage.

## License

[MIT](LICENSE)
