# TODO example

A small Vue frontend driven by HOHL specs. This is a typical app, not a domain-specific demo.

You can read it at two depths:

- coarse: [`hohl/app.hohl`](hohl/app.hohl) is enough to understand the product
- detailed: the other files split data, actions, UI, and design when you want more control

## Specs

| Spec | Role |
| --- | --- |
| `hohl/app.hohl` | Product intent |
| `hohl/design/design_system.hohl` | Shared colors, radius, spacing |
| `hohl/entities/todo.hohl` | Task model, create/toggle/filter |
| `hohl/features/todo_list.hohl` | List actions and local storage |
| `hohl/ui/todo_item.hohl` | One row: checkbox, title, delete |
| `hohl/ui/todo_app.hohl` | Page, filters, empty state, mobile form |

`hohl.config.json` chooses Vue + CSS and writes generated files to `frontend/src/generated`.

Without `--target`, HOHL builds `ui/*.hohl` as Vue and the other specs as TypeScript.

## Rebuild from specs

```bash
hohl check examples/todo/hohl
hohl build examples/todo/hohl
hohl watch examples/todo/hohl
```

Or one file at a time:

```bash
hohl build examples/todo/hohl/entities/todo.hohl
hohl build examples/todo/hohl/features/todo_list.hohl
hohl build examples/todo/hohl/ui/todo_item.hohl
hohl build examples/todo/hohl/ui/todo_app.hohl
```

`hohl build` writes source and runs the generated Node tests. It does not start Vite.

## Run the app

The committed `frontend/src/generated` files are a runnable snapshot.

```bash
cd examples/todo/frontend
npm install
npm run dev
```

Then add a task, mark it done, switch All / Active / Done, delete a row, and reload the page. The list should still be there.

Production bundle:

```bash
npm run build
```
