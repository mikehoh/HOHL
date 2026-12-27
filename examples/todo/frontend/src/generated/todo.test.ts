import assert from "node:assert/strict";
import { test } from "node:test";
import { createTodo, toggleTodo, visibleTodos } from "./todo.ts";

test("createTodo trims the title and starts unfinished", () => {
  const now = new Date("2026-01-01T00:00:00.000Z");
  const todo = createTodo("  Buy milk  ", now);
  assert.equal(todo.title, "Buy milk");
  assert.equal(todo.done, false);
  assert.equal(todo.createdAt, now.toISOString());
});

test("createTodo rejects empty titles", () => {
  assert.throws(() => createTodo("   "), /Title is required/);
});

test("toggleTodo flips done", () => {
  const todo = createTodo("Read");
  assert.equal(toggleTodo(todo).done, true);
});

test("visibleTodos filters without reordering", () => {
  const todos = [
    { id: "1", title: "A", done: false, createdAt: "" },
    { id: "2", title: "B", done: true, createdAt: "" },
    { id: "3", title: "C", done: false, createdAt: "" },
  ];
  assert.deepEqual(
    visibleTodos(todos, "active").map((todo) => todo.id),
    ["1", "3"],
  );
  assert.deepEqual(
    visibleTodos(todos, "done").map((todo) => todo.id),
    ["2"],
  );
});
