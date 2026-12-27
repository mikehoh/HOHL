<script setup lang="ts">
import type { Todo } from "../todo.ts";

defineProps<{
  todo: Todo;
}>();

const emit = defineEmits<{
  toggle: [id: string];
  remove: [id: string];
}>();
</script>

<template>
  <article class="todo-item" :class="{ done: todo.done }">
    <label class="todo-main">
      <input
        type="checkbox"
        :checked="todo.done"
        @change="emit('toggle', todo.id)"
      />
      <span>{{ todo.title }}</span>
    </label>
    <button type="button" class="danger" @click="emit('remove', todo.id)">Delete</button>
  </article>
</template>

<style scoped>
.todo-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
}

.todo-main {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: 44px;
  flex: 1;
}

.done span {
  color: var(--color-muted);
  text-decoration: line-through;
}

.danger {
  border: 0;
  background: transparent;
  color: var(--color-danger);
  cursor: pointer;
  min-height: 44px;
}
</style>
