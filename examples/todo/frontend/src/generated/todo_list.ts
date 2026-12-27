import { createTodo, toggleTodo, visibleTodos, type Todo, type TodoFilter } from "./todo.ts";

const STORAGE_KEY = "hohl.todo";

export function loadTodos(storage: Pick<Storage, "getItem"> = localStorage): Todo[] {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Todo[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTodos(todos: Todo[], storage: Pick<Storage, "setItem"> = localStorage): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(todos));
}

export function addTodo(todos: Todo[], title: string, now: Date = new Date()): Todo[] {
  return [...todos, createTodo(title, now)];
}

export function toggleTodoInList(todos: Todo[], id: string): Todo[] {
  return todos.map((todo) => (todo.id === id ? toggleTodo(todo) : todo));
}

export function removeTodo(todos: Todo[], id: string): Todo[] {
  return todos.filter((todo) => todo.id !== id);
}

export function filterTodos(todos: Todo[], filter: TodoFilter): Todo[] {
  return visibleTodos(todos, filter);
}

export function activeCount(todos: Todo[]): number {
  return todos.filter((todo) => !todo.done).length;
}
