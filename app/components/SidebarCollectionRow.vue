<script setup lang="ts">
const props = defineProps<{
  db: string;
  name: string;
  count: number;
  active: boolean;
  pinned: boolean;
  /** Name the owning database on the row — for pinned rows, which live outside their tree. */
  showDatabase?: boolean;
  /** Indent under a database header; pinned rows sit flush. */
  indented?: boolean;
  /** Current filter query, highlighted inside the collection name. */
  filter?: string;
}>();

const emit = defineEmits<{
  select: [];
  togglePin: [];
}>();

const nameSegments = computed(() => splitFilterMatch(props.name, props.filter ?? ""));
</script>

<template>
  <li class="group/row relative">
    <button type="button" :title="`${name} — ${formatNumber(count)} documents`"
      :aria-current="active ? 'true' : undefined" :class="[
        'flex w-full items-center gap-2 rounded-md py-1.5 pr-8 text-sm',
        indented ? 'pl-6' : 'pl-3',
        active
          ? 'bg-primary/10 font-medium text-highlighted'
          : 'text-toned hover:bg-elevated/60 hover:text-highlighted',
      ]" @click="emit('select')">
      <span aria-hidden="true" :class="['h-4 w-0.5 shrink-0 rounded-full', active ? 'bg-primary' : 'bg-transparent']" />

      <span class="min-w-0 flex-1 truncate text-left">{{ nameSegments.before
        }}<mark v-if="nameSegments.match" class="rounded-xs bg-primary/20 text-primary">{{ nameSegments.match
        }}</mark>{{ nameSegments.after }}</span>

      <span v-if="showDatabase"
        class="flex max-w-32 shrink-0 items-center gap-1.5 rounded-full border border-default bg-elevated/60 px-2 py-0.5">
        <span aria-hidden="true" :class="['size-1.5 shrink-0 rounded-full', databaseColor(db)]" />
        <span class="truncate font-mono text-[10px] text-dimmed">{{ db }}</span>
      </span>

      <span class="shrink-0 font-mono text-xs text-dimmed">{{ formatNumber(count) }}</span>
    </button>

    <UButton icon="i-lucide-star" size="xs" color="neutral" variant="ghost"
      :aria-label="pinned ? 'Unpin collection' : 'Pin collection'"
      :title="pinned ? 'Unpin collection' : 'Pin collection'" :class="[
        'absolute top-1/2 right-1 -translate-y-1/2',
        pinned
          ? 'text-primary'
          : 'opacity-0 transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100',
      ]" @click="emit('togglePin')" />
  </li>
</template>
