import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("TodoItem keeps the public contract", () => {
  const src = readFileSync(new URL("./todo_item.vue", import.meta.url), "utf8");
  assert.match(src, /todo: Todo/);
  assert.match(src, /toggle/);
  assert.match(src, /remove/);
  assert.match(src, /checkbox/);
});
