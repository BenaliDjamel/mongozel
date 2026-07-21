<script setup lang="ts">
import type { ContextMenuItem } from "@nuxt/ui";

const props = defineProps<{
  /** One document in relaxed EJSON form ({$oid}, {$date}, ...). */
  document: Record<string, unknown>;
  view: "list" | "json";
}>();

const emit = defineEmits<{
  /** The user wants to clone this document. */
  clone: [];
  /** The user wants to delete this document (confirmation follows). */
  delete: [];
}>();

// The expansion channel is provided per card, so the toggle reaches every
// node of this document and nothing outside it.
const { expandAll, collapseAll } = provideDocumentTreeExpansion();

const allExpanded = ref(false);

function toggleExpandAll() {
  if (allExpanded.value) collapseAll();
  else expandAll();

  allExpanded.value = !allExpanded.value;
}

const toast = useToast();

/** Field the context menu targets; undefined means the whole document. */
const contextTarget = ref<{ path: string; value: unknown }>();

// One menu per card, not one per node: rows stamp data-field-path, and this
// capture-phase handler resolves the clicked node before the menu opens.
function captureContextTarget(event: MouseEvent) {
  const row =
    event.target instanceof Element
      ? event.target.closest("[data-field-path]")
      : null;
  const path = row instanceof HTMLElement ? row.dataset.fieldPath : undefined;

  // "" is the JSON view's root line — the whole document, like no row at all.
  contextTarget.value = path
    ? { path, value: resolveFieldPath(props.document, path) }
    : undefined;
}

const contextMenuItems = computed<ContextMenuItem[]>(() => {
  const target = contextTarget.value;
  const label = target ? target.path.split(".").pop()! : "document";

  const items: ContextMenuItem[] = [];

  // Shell text only helps for scalar leaves (ObjectId('...'), ISODate('...'));
  // objects, arrays and the whole document copy as JSON instead.
  if (target && !isExpandableEjson(target.value)) {
    items.push({
      label: `Copy ${label}`,
      icon: "i-lucide-copy",
      onSelect: () => copyToClipboard(valueToShellText(target.value), label),
    });
  }

  items.push({
    label: "Copy as JSON",
    icon: "i-lucide-braces",
    onSelect: () =>
      copyToClipboard(
        JSON.stringify(target ? target.value : props.document, null, 2),
        `${label} as JSON`,
      ),
  });

  if (target) {
    items.push({
      label: "Copy path",
      icon: "i-lucide-route",
      onSelect: () => copyToClipboard(target.path, "path"),
    });
  }

  return items;
});

async function copyToClipboard(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);

    toast.add({
      title: `Copied ${label}`,
      icon: "i-lucide-clipboard-check",
      color: "success",
    });
  } catch (error) {
    // Clipboard access needs a secure context and focus; say why it failed.
    toast.add({
      title: "Could not copy",
      description: error instanceof Error ? error.message : String(error),
      icon: "i-lucide-clipboard-x",
      color: "error",
    });
  }
}
</script>

<template>
  <article class="group relative rounded-lg border border-default bg-elevated/40">
    <!-- Actions float over the first line; revealed on hover or focus, like
         the connection list's row action. The toggle's label names the
         action it will perform, so no aria-pressed. -->
    <div
      class="absolute top-2 right-2 z-10 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
      <UButton icon="i-lucide-copy-plus" size="xs" color="neutral" variant="subtle" aria-label="Clone document"
        title="Clone document" @click="emit('clone')" />
      <UButton icon="i-lucide-trash-2" size="xs" color="neutral" variant="subtle" aria-label="Delete document"
        title="Delete document" @click="emit('delete')" />
      <UButton :icon="allExpanded ? 'i-lucide-chevrons-down-up' : 'i-lucide-chevrons-up-down'" size="xs"
        color="neutral" variant="subtle" :aria-label="allExpanded ? 'Collapse all fields' : 'Expand all fields'"
        :title="allExpanded ? 'Collapse all fields' : 'Expand all fields'" @click="toggleExpandAll" />
    </div>

    <UContextMenu :items="contextMenuItems">
      <div @contextmenu.capture="captureContextTarget">
        <DocumentJson v-if="view === 'json'" :document="document" />
        <DocumentFields v-else :document="document" />
      </div>
    </UContextMenu>
  </article>
</template>
