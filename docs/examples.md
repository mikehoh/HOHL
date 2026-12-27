# Examples

HOHL lets you write in any language and syntax that makes sense to you. That can be a made-up program, a plain-language note, or a detailed project layout. Split files, tokens, and UI contracts only when you want more control.

| Style | Where to look | What you write |
| --- | --- | --- |
| Your own notation | [`examples/01_fibonacci.hohl`](../examples/01_fibonacci.hohl) | A small program in invented syntax |
| One task | [`examples/02_discount_rules.hohl`](../examples/02_discount_rules.hohl) | Result and rules |
| Small app | [`examples/todo/hohl/app.hohl`](../examples/todo/hohl/app.hohl) | What the product should do |
| More control | [`examples/todo`](../examples/todo) | Data, actions, UI, design |

## Logic examples

These files stay free-form. [`examples/01_fibonacci.hohl`](../examples/01_fibonacci.hohl) looks like a program in a language of its own:

```text
function fibonacci(x):
  return the x-th fibonacci number
  for negative or non-integer x -> return 0

a = fibonacci(5)
b = a as string
c = replace every "5" in b with "9"

print a, b, c
```

[`examples/02_discount_rules.hohl`](../examples/02_discount_rules.hohl) is closer to ordinary language. Both are valid HOHL.

### Discount rules

`examples/02_discount_rules.hohl`:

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

```bash
hohl check examples/02_discount_rules.hohl
hohl build examples/02_discount_rules.hohl
hohl build examples/02_discount_rules.hohl --target python
```

### Other logic files

| File | What it shows |
| --- | --- |
| `examples/01_fibonacci.hohl` | Describe the result, not the formula |
| `examples/03_csv_summary.hohl` | Parsing and grouping |
| `examples/04_password_check.hohl` | Validation result |
| `examples/05_rate_limiter.hohl` | Time-based state |
| `examples/06_next_working_time.hohl` | Calendar rules |
| `examples/multifile/` | Linking two specs |

A multifile spec can mention another file or an exported symbol:

```text
use isInStock from medicine.hohl
filter items with isInStock(item)
```

After the first module is built, `.hohl-index.json` gives the second module the contract and import path.

## TODO web app

[`examples/todo`](../examples/todo) is a small Vue TODO list.

### App intent

`examples/todo/hohl/app.hohl`:

```text
A simple TODO list for one person.

The user can add a task, mark it done, delete it, and filter the list.
Tasks stay after reload.
The screen should stay usable on a phone.
```

### Design tokens

`examples/todo/hohl/design/design_system.hohl`:

```text
Colors:
  primary: #2563EB
  background: #F8FAFC
  surface: #FFFFFF
  text: #1E293B
  muted: #64748B
  border: #E5E7EB
  danger: #DC2626
  success: #16A34A

Cards and panels use 12px radius.
Buttons and inputs use 8px radius.
```

### Entity

`examples/todo/hohl/entities/todo.hohl`:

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

### Feature

`examples/todo/hohl/features/todo_list.hohl`:

```text
use Todo, createTodo, toggleTodo, visibleTodos from todo.hohl

Keep a list of todos in memory.
Load and save the list in local storage under "hohl.todo".
```

### UI

`examples/todo/hohl/ui/todo_item.hohl`:

```text
Component: TodoItem
use Todo from todo.hohl

Left: checkbox for done.
Center: title. Done tasks look muted and crossed out.
Right: delete button.

Events:
  toggle(id)
  remove(id)
```

`examples/todo/hohl/ui/todo_app.hohl` describes the page: input, Add, filters, list, empty state, remaining count, and a stacked form on a narrow screen.

### Run

```bash
hohl build examples/todo/hohl
cd examples/todo/frontend
npm install
npm run dev
```

The committed generated files are a snapshot. Change a `.hohl` file and rebuild when a rule or layout should change.

Try the page: add a task, mark it done, filter Active/Done, reload, and confirm the list is still there.
