# Getting started

HOHL lets you write a program in any language and syntax that feels logical to you. A `*.hohl` file can be ordinary human language, or a small invented program such as [`examples/01_fibonacci.hohl`](../examples/01_fibonacci.hohl). There is no required syntax, and you can start with one file.

HOHL checks ambiguities, locks answers, generates ordinary source code, and runs tests. File layout, components, and styles can come later.

## Install

Requires Node.js 22+.

```bash
npm install -g github:mikehoh/HOHL
```

Or from a clone:

```bash
git clone https://github.com/mikehoh/HOHL.git
cd HOHL
npm link
```

## Check the AI provider

```bash
hohl doctor
```

If no local agent is found, configure one once:

```bash
hohl setup
```

`setup` writes `~/.config/hohl/config.json`. It is about this machine, not about one project.

## Start a project

```bash
mkdir my-app
cd my-app
hohl init
```

`init` asks for project kind, framework, styling, and output folders, then writes:

- `hohl.config.json`
- `hohl/app.hohl`
- `hohl/design/design_system.hohl`
- empty `entities/`, `features/`, `ui/`, `api/` folders
- a thin frontend shell when the project is a web app

Non-interactive:

```bash
hohl init --yes --project todo --kind frontend --framework vue --styling css
```

## First spec

You can start with your own notation, or with one plain file such as `hohl/app.hohl`:

```text
A simple TODO list for one person.
The user can add a task, mark it done, delete it, and filter the list.
Tasks stay after reload.
```

```bash
hohl check hohl/app.hohl
hohl build hohl/app.hohl
```

If you later want more control, split the same intent into `entities/`, `features/`, and `ui/` as in [`examples/todo`](../examples/todo).

In a web project, `ui/*.hohl` files build to the configured frontend framework. Entity and feature specs build to TypeScript.

Then open the generated files and keep editing the spec when a rule changes.
