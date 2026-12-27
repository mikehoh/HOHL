# Web applications

HOHL does not replace Vue, React, HTML, CSS, or Vite. It stores intent and asks the model to write ordinary project files for the stack in `hohl.config.json`.

```text
.hohl specs
   -> hohl check / build
   -> frontend/src or backend/src
   -> vite / node / tsc
   -> browser or server
```

## Suggested layout

```text
todo/
  hohl.config.json
  hohl/
    app.hohl
    design/design_system.hohl
    entities/todo.hohl
    features/todo_list.hohl
    ui/todo_item.hohl
    ui/todo_app.hohl
  frontend/
    package.json
    vite.config.ts
    src/
      App.vue
      generated/
```

See [`examples/todo`](../examples/todo).

## Build then run

```bash
hohl build examples/todo/hohl

cd examples/todo/frontend
npm install
npm run dev
```

Without `--target`, specs under `ui/` become Vue files and the other specs become TypeScript modules. You can still build one file:

```bash
hohl build examples/todo/hohl/entities/todo.hohl
hohl build examples/todo/hohl/ui/todo_app.hohl
```

Vite appears only after source files exist. Use:

- `npm run dev` for the local server
- `npm run build` / `vite build` for `dist/`

## Framework choice

| `frontend.framework` | Generated UI |
| --- | --- |
| `vue` | Vue 3 SFCs |
| `react` | React components |
| `none` | HTML/CSS/JS modules |

Domain rules can still be generated as TypeScript modules and imported by the UI.

## What stays outside HOHL

- images, fonts, icons
- Vite config and npm scripts
- deployment
- hand-written shell files such as `main.ts` and `App.vue`

HOHL may generate components into `frontend/src/generated`. The app shell mounts them.
