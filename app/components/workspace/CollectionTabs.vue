<script setup lang="ts">
import type { CollectionTab } from "~/utils/collection-tabs";

// Tab strip of open collections, wired as a full ARIA tablist: roving
// tabindex, arrow-key navigation with selection following focus (switching
// tabs is cheap — pages come from the payload cache), Delete to close,
// P to pin. The close-all button sits outside the tablist, where a
// non-tab child is allowed.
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
  togglePin: [tab: CollectionTab];
  closeAll: [];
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

const { setTabElement, focusTab, handleTabKeydown } = useRovingTablist({
  tabCount: () => props.tabs.length,
  onSelect: selectTab,
  onDelete: closeTab,
  onTogglePin: togglePin,
});

function selectTab(index: number) {
  const tab = props.tabs[index];
  if (!tab) return;

  emit("select", tab);
}

function togglePin(index: number) {
  const tab = props.tabs[index];
  if (!tab) return;

  emit("togglePin", tab);
}

async function closeTab(index: number) {
  const tab = props.tabs[index];
  if (!tab) return;

  emit("close", tab);

  // The strip just shrank: keep focus on the tab that took this slot —
  // or, when the last tab went, on the panel, so focus never drops to body.
  await nextTick();

  if (props.tabs.length === 0) {
    focusPanel();
    return;
  }

  focusTab(Math.min(index, props.tabs.length - 1));
}

function focusPanel() {
  document.getElementById(props.panelId)?.focus();
}

// Pinning is what protects a tab from a bulk close, so say so on the button.
const hasPinnedTabs = computed(() => props.tabs.some((tab) => tab.pinned));
const hasUnpinnedTabs = computed(() => props.tabs.some((tab) => !tab.pinned));

const closeAllLabel = computed(() =>
  hasPinnedTabs.value ? "Close all unpinned tabs" : "Close all tabs",
);

async function closeAllTabs() {
  emit("closeAll");

  await nextTick();

  if (props.tabs.length === 0) focusPanel();
  else focusTab(0);
}
</script>

<template>
  <div v-if="tabs.length" class="flex shrink-0 items-stretch border-b border-muted bg-chrome">
    <div role="tablist" aria-label="Open collections" class="flex min-w-0 flex-1 items-center overflow-x-auto">
      <!-- A div, not a button: the pin and close controls nest inside, and
           nested buttons are invalid HTML. aria-label keeps the tab's name
           free of those buttons' labels. -->
      <div v-for="(tab, index) in tabs" :id="tabId(index)" :key="`${tab.db}/${tab.collection}`"
        :ref="(element) => setTabElement(index, element)" role="tab" :tabindex="tabindexFor(index)"
        :aria-controls="panelId" :aria-selected="isActive(tab)"
        :aria-label="`${tab.db} › ${tab.collection}${tab.pinned ? ' (pinned)' : ''}`"
        :title="`${tab.db} › ${tab.collection}`" :class="[
          'group/tab flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 font-mono text-sm transition-colors',
          isActive(tab)
            ? 'border-primary bg-default text-highlighted'
            : 'border-transparent text-muted hover:text-highlighted',
        ]" @click="selectTab(index)" @keydown="handleTabKeydown($event, index)">
        <span aria-hidden="true" :class="['size-2 shrink-0 rounded-full', databaseColor(tab.db)]" />
        <span>{{ tab.collection }}</span>

        <button type="button" tabindex="-1" :aria-label="tab.pinned ? `Unpin ${tab.collection}` : `Pin ${tab.collection}`"
          :title="tab.pinned ? 'Unpin tab (P)' : 'Pin tab (P)'" :class="[
            'rounded p-0.5 hover:bg-elevated hover:text-highlighted',
            tab.pinned
              ? 'text-primary'
              : 'text-dimmed opacity-0 transition-opacity group-hover/tab:opacity-100 group-focus-within/tab:opacity-100',
          ]" @click.stop="togglePin(index)">
          <UIcon :name="tab.pinned ? 'i-lucide-pin-off' : 'i-lucide-pin'" class="size-3.5" aria-hidden="true" />
        </button>

        <button type="button" tabindex="-1" :aria-label="`Close ${tab.collection}`" title="Close tab (Delete)"
          class="rounded p-0.5 text-dimmed hover:bg-elevated hover:text-highlighted" @click.stop="closeTab(index)">
          <UIcon name="i-lucide-x" class="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>

    <div v-if="hasUnpinnedTabs" class="flex shrink-0 items-center border-l border-default px-1">
      <UButton icon="i-lucide-list-x" size="xs" color="neutral" variant="ghost" :aria-label="closeAllLabel"
        :title="closeAllLabel" @click="closeAllTabs" />
    </div>
  </div>
</template>
