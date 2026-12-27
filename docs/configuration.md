# Configuration

Put `hohl.config.json` in the project root. HOHL walks upward from the spec file to find it.

## Logic-only project

```json
{
  "root": "./hohl",
  "defaultTarget": "ts",
  "targets": {
    "ts": { "outDir": "./build/ts" },
    "python": { "outDir": "./build/python" }
  }
}
```

## Web project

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
  },
  "targets": {
    "ts": { "outDir": "./frontend/src/generated" },
    "vue": { "outDir": "./frontend/src/generated" }
  }
}
```

HOHL does not invent the stack. The config is passed to the model as context:

- `frontend.framework`: `vue`, `react`, or `none`
- `frontend.styling`: `tailwind`, `css`, or `css-modules`
- `frontend.bundler`: usually `vite`
- `backend.framework`: for example `hono`

If you ever use `framework: auto` in your own workflow, lock the chosen value in this file before the next build. Otherwise the next generation may switch stacks.

## Path rules

- `root` and `outDir` are resolved from the folder that contains `hohl.config.json`
- `.hohl-index.json` lives in `root`
- subfolders under `root` are preserved under `outDir`
- CLI `--root`, `--out`, and `--target` override the file
- if `targets.ts.outDir` is missing, TypeScript output falls back to `frontend.outDir`, then `backend.outDir`
- without `--target`, `ui/*.hohl` uses the frontend framework and other specs use TypeScript

## Index

After `build`, `.hohl-index.json` stores:

- exported symbols
- a compact contract, including UI props/events/states when present
- `dependsOn` links
- generated artifact paths

Other specs receive those contracts instead of full source files.
