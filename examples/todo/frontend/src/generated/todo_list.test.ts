import assert from "node:assert/strict";
import { test } from "node:test";
import {
  activeCount,
  addTodo,
  filterTodos,
  loadTodos,
  removeTodo,
  saveTodos,
  toggleTodoInList,
} from "./todo_list.ts";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem(key: string) {
      return data[key] ?? null;
    },
    setItem(key: string, value: string) {
      data[key] = value;
    },
  };
}

test("add, toggle, and remove keep list identity", () => {
  const first = addTodo([], "Write spec", new Date("2026-01-01T00:00:00.000Z"));
  const toggled = toggleTodoInList(first, first[0].id);
  assert.equal(toggled[0].done, true);
  assert.equal(activeCount(toggled), 0);
  assert.equal(removeTodo(toggled, first[0].id).length, 0);
  assert.equal(filterTodos(first, "active").length, 1);
});

test("storage falls back to an empty list", () => {
  assert.deepEqual(loadTodos(memoryStorage()), []);
  assert.deepEqual(loadTodos(memoryStorage({ "hohl.todo": "nope" })), []);
});

test("storage roundtrip keeps todos", () => {
  const storage = memoryStorage();
  const todos = addTodo([], "Persist me");
  saveTodos(todos, storage);
  assert.equal(loadTodos(storage)[0]?.title, "Persist me");
});
