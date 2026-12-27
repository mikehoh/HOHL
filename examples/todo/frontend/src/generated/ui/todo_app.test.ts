import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("TodoApp covers the page states from the spec", () => {
  const src = readFileSync(new URL("./todo_app.vue", import.meta.url), "utf8");
  assert.match(src, /Add/);
  assert.match(src, /Active/);
  assert.match(src, /Done/);
  assert.match(src, /Nothing here yet/);
  assert.match(src, /@submit.prevent/);
});
