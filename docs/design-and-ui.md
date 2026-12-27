# Design system and UI contracts

## Free-form UI specs

HOHL stays a free-form language. A component spec can look like this:

```text
Component: TodoItem
use Todo from todo.hohl

Show one task as a compact card.
Left: checkbox for done.
Center: title. Done tasks look muted and crossed out.
Right: delete button.

Events:
  toggle(id)
  remove(id)

Use the design system surface, border, and radius.
Keep the row easy to tap on mobile.
```

A page spec can stay equally plain:

```text
Page: TodoApp
use todo_list.hohl, TodoItem, design_system.hohl

A single page:
  title: Todos
  input and Add button
  filters: All, Active, Done
  list of TodoItem
  empty state when nothing matches the filter
  remaining active count

Enter in the input also adds a task.
On a narrow screen the form stacks vertically.
```

When you need precision, add structured notes:

```text
Responsive:
  desktop: 3 columns
  tablet: 2 columns
  mobile: 1 column
```

Structured fields are optional. They are not a new CSS language.

## Design tokens

Put shared visual decisions in `design_system.hohl`:

```text
Design system for the TODO app.
Clean, compact, light UI.

Colors:
  primary: #2563EB
  surface: #FFFFFF
  border: #E5E7EB
  danger: #DC2626
Radius: cards 12px
```

HOHL automatically links `design_system.hohl` into other specs in the same root. The model should reuse those tokens instead of inventing `13px` in one card and `15px` in another.

Keep implementation details out of feature specs. Write `rounded cards` or `use the design system radius`, not a one-off CSS rule copied from generated code.

In the TODO example, the shell maps those tokens to CSS variables:

```css
:root {
  --color-primary: #2563eb;
  --radius-card: 12px;
}
```

Generated components can then use `var(--color-primary)` and `var(--radius-card)`.

## UI contracts

After build, the index stores a public contract, for example:

```text
TodoItem props: todo
events: toggle(id), remove(id)
states: normal, done
```

Later changes should keep that contract unless the spec itself changes it. `hohl check` can ask about missing empty, error, or mobile states.

## Styling output

The same spec can become different code:

| `frontend.styling` | Typical output |
| --- | --- |
| `css` | CSS or CSS variables |
| `tailwind` | utility classes |
| `css-modules` | `*.module.css` |

The TODO example uses `css`. Switch `hohl.config.json` to `tailwind` only when the frontend actually has Tailwind installed.

## Visual references

If a screenshot or Figma frame exists, mention it in the spec:

```text
Design reference: Figma / Todo / Item row
```

HOHL does not replace Figma. The reference is extra context for the model.
