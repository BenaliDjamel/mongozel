<script setup lang="ts">
import type { CollectionTab } from "~/composables/useCollectionTabs";

// Tab strip of open collections, wired as a full ARIA tablist: roving
// tabindex, arrow-key navigation with selection following focus (switching
// tabs is cheap — pages come from the payload cache), Delete to close.
const props = defineProps<{
  tabs: CollectionTab[];
  selectedDb?: string;
  selectedCollection?: string;
  /** id of the tabpanel element these tabs control. */
  panelId: string;
}>();

const emit = defineEmits<{
  select: [tab: CollectionTab];
  close: [tab: CollectionTab];
}>();

/** Unique per instance, so tab ids never collide across connection pages. */
const baseId = useId();

function tabId(index: number): string {
  return `${baseId}-tab-${index}`;
}

function isActive(tab: CollectionTab): boolean {
  return (
    tab.db === props.selectedDb && tab.collection === props.selectedCollection
  );
}

const activeIndex = computed(() => props.tabs.findIndex(isActive));

/** Roving tabindex: only one tab is in the Tab order — the active one, or the
 * first while none is active (tabs can outlive the selection). */
function tabindexFor(index: number): number {
  const reachableIndex = activeIndex.value === -1 ? 0 : activeIndex.value;

  return index === reachableIndex ? 0 : -1;
}

// Template refs land here by index, so keyboard moves can focus their target.
const tabElements = ref<(HTMLElement | undefined)[]>([]);

onBeforeUpdate(() => {
  tabElements.value = [];
});

function setTabElement(index: number, element: unknown) {
  tabElements.value[index] = (element as HTMLElement | null) ?? undefined;
}

async function focusTab(index: number) {
  await nextTick();
  tabElements.value[index]?.focus();
}

function selectTab(index: number) {
  const tab = props.tabs[index];
  if (!tab) return;

  emit("select", tab);
  focusTab(index);
}

async function closeTab(index: number) {
  const tab = props.tabs[index];
  if (!tab) return;

  emit("close", tab);

  // The strip just shrank: keep focus on the tab that took this slot —
  // or, when the last tab went, on the panel, so focus never drops to body.
  await nextTick();

  if (props.tabs.length === 0) {
    document.getElementById(props.panelId)?.focus();
    return;
  }

  focusTab(Math.min(index, props.tabs.length - 1));
}

function handleTabKeydown(event: KeyboardEvent, index: number) {
  const lastIndex = props.tabs.length - 1;
  let targetIndex: number;

  switch (event.key) {
    case "ArrowRight":
      targetIndex = index === lastIndex ? 0 : index + 1;
      break;
    case "ArrowLeft":
      targetIndex = index === 0 ? lastIndex : index - 1;
      break;
    case "Home":
      targetIndex = 0;
      break;
    case "End":
      targetIndex = lastIndex;
      break;
    case "Delete":
      event.preventDefault();
      closeTab(index);
      return;
    case "Enter":
    case " ":
      targetIndex = index;
      break;
    default:
      return;
  }

  event.preventDefault();
  selectTab(targetIndex);
}
</script>

<template>
  <div v-if="tabs.length" role="tablist" aria-label="Open collections"
    class="flex shrink-0 items-center overflow-x-auto border-b border-default">
    <!-- A div, not a button: the close control nests inside, and nested
         buttons are invalid HTML. aria-label keeps the tab's name free of
         the close button's label. -->
    <div v-for="(tab, index) in tabs" :id="tabId(index)" :key="`${tab.db}/${tab.collection}`"
      :ref="(element) => setTabElement(index, element)" role="tab" :tabindex="tabindexFor(index)"
      :aria-controls="panelId" :aria-selected="isActive(tab)" :aria-label="`${tab.db} › ${tab.collection}`"
      :title="`${tab.db} › ${tab.collection}`" :class="[
        'flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 font-mono text-sm transition-colors',
        isActive(tab)
          ? 'border-primary text-highlighted'
          : 'border-transparent text-muted hover:text-highlighted',
      ]" @click="selectTab(index)" @keydown="handleTabKeydown($event, index)">
      <span aria-hidden="true" :class="['size-2 shrink-0 rounded-full', databaseColor(tab.db)]" />
      <span>{{ tab.collection }}</span>
      <button type="button" tabindex="-1" :aria-label="`Close ${tab.collection}`"
        class="rounded p-0.5 text-dimmed hover:bg-elevated hover:text-highlighted" @click.stop="closeTab(index)">
        <UIcon name="i-lucide-x" class="size-3.5" />
      </button>
    </div>
  </div>
</template>
