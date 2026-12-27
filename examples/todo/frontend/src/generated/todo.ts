export type Todo = {
  id: string;
  title: string;
  done: boolean;
  createdAt: string;
};

export type TodoFilter = "all" | "active" | "done";

export function createTodo(title: string, now: Date = new Date()): Todo {
  const trimmed = title.trim();
  if (!trimmed) {
    throw new Error("Title is required");
  }
  return {
    id: `${now.getTime()}-${Math.random().toString(16).slice(2)}`,
    title: trimmed,
    done: false,
    createdAt: now.toISOString(),
  };
}

export function toggleTodo(todo: Todo): Todo {
  return { ...todo, done: !todo.done };
}

export function visibleTodos(todos: Todo[], filter: TodoFilter): Todo[] {
  if (filter === "active") return todos.filter((todo) => !todo.done);
  if (filter === "done") return todos.filter((todo) => todo.done);
  return todos;
}
