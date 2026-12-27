# CLI

```text
hohl <file.hohl> [options]        Shorthand for build
hohl check <file.hohl|dir>        Find ambiguities and write *.hohl.lock.json
hohl build <file.hohl|dir>        Generate source + tests and run tests
hohl watch <file.hohl|dir>        Rebuild on spec changes
hohl init                         Scaffold a project
hohl setup                        Global AI provider
hohl doctor                       Detected providers
```

## Targets

`--target ts|python|vue|react|web`

- `ts` / `python` — domain logic modules and unit tests
- `vue` / `react` / `web` — UI components or framework-free pages

Without `--target`, HOHL chooses a target from the spec path and `hohl.config.json`:

- files under `ui/` use `frontend.framework` (`vue`, `react`, or `web`)
- other specs use `ts`, unless the project is a Python backend API spec
- otherwise it uses `defaultTarget`, then `ts`

`--target` still forces one backend for the command.

## Common flags

- `--root <dir>` — spec root and `.hohl-index.json`
- `--out <dir>` — override generated output
- `--provider auto|claude|codex|gemini|agy|ollama|api`
- `--dry-run` — show check questions without writing a lock
- `--no-test` — skip generated tests

## What each command owns

| Command | Responsibility |
| --- | --- |
| `hohl check` | Specs, missing decisions, links |
| `hohl build` | Generate/update source, run HOHL tests |
| `hohl watch` | Repeat build when a spec changes |
| `vite build` | Production frontend bundle |

`hohl build` does not start Vite and does not create a production bundle.

A directory is built in a stable order: design, entities, features/api, then UI.

## Watch

```bash
hohl watch examples/02_discount_rules.hohl
hohl watch examples/todo/hohl
```

Watching a directory rebuilds the changed `.hohl` file and specs that depend on it. Vite, if you use it, stays a separate process and updates the browser through HMR.

## Init flags

```bash
hohl init --yes --project todo --kind frontend --framework vue --styling css
```

`--kind` can be `logic`, `frontend`, or `fullstack`.
