<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import TodoItem from "./todo_item.vue";
import {
  activeCount,
  addTodo,
  filterTodos,
  loadTodos,
  removeTodo,
  saveTodos,
  toggleTodoInList,
} from "../todo_list.ts";
import type { Todo, TodoFilter } from "../todo.ts";

const todos = ref<Todo[]>([]);
const draft = ref("");
const filter = ref<TodoFilter>("all");
const error = ref("");

const visible = computed(() => filterTodos(todos.value, filter.value));
const remaining = computed(() => activeCount(todos.value));

onMounted(() => {
  todos.value = loadTodos();
});

watch(
  todos,
  (value) => {
    saveTodos(value);
  },
  { deep: true },
);

function submit(): void {
  try {
    todos.value = addTodo(todos.value, draft.value);
    draft.value = "";
    error.value = "";
  } catch (err) {
    error.value = (err as Error).message;
  }
}
</script>

<template>
  <main class="todo-app">
    <h1>Todos</h1>
    <form class="composer" @submit.prevent="submit">
      <input v-model="draft" type="text" placeholder="What needs doing?" />
      <button type="submit">Add</button>
    </form>
    <p v-if="error" class="error">{{ error }}</p>

    <div class="filters">
      <button type="button" :class="{ active: filter === 'all' }" @click="filter = 'all'">All</button>
      <button type="button" :class="{ active: filter === 'active' }" @click="filter = 'active'">Active</button>
      <button type="button" :class="{ active: filter === 'done' }" @click="filter = 'done'">Done</button>
    </div>

    <p class="muted">{{ remaining }} active</p>

    <section v-if="visible.length === 0" class="empty">Nothing here yet.</section>
    <section v-else class="list">
      <TodoItem
        v-for="todo in visible"
        :key="todo.id"
        :todo="todo"
        @toggle="todos = toggleTodoInList(todos, $event)"
        @remove="todos = removeTodo(todos, $event)"
      />
    </section>
  </main>
</template>

<style scoped>
.todo-app {
  max-width: 640px;
  margin: 0 auto;
  padding: var(--space-6) var(--space-4);
}

.composer {
  display: flex;
  gap: var(--space-2);
}

.composer input {
  flex: 1;
  min-height: 44px;
  padding: 0 var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  background: var(--color-surface);
}

.composer button,
.filters button {
  min-height: 44px;
  padding: 0 var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  background: var(--color-surface);
  cursor: pointer;
}

.composer button {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: white;
}

.filters {
  display: flex;
  gap: var(--space-2);
  margin-top: var(--space-4);
}

.filters .active {
  border-color: var(--color-primary);
  color: var(--color-primary);
}

.list {
  display: grid;
  gap: var(--space-3);
}

.muted,
.empty {
  color: var(--color-muted);
}

.error {
  color: var(--color-danger);
}

@media (max-width: 640px) {
  .composer {
    flex-direction: column;
  }
}
</style>
