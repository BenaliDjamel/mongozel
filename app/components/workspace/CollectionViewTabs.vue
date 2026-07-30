<script setup lang="ts">
import type { CollectionView } from "~/composables/useCollectionView";

// View switcher for one collection — Documents, Aggregations, Indexes —
// wired as a full ARIA tablist: roving tabindex, arrow keys with selection
// following focus. Panels mount on first visit and then stay mounted, so
// query bar text and pipeline drafts survive switching back and forth.
const view = defineModel<CollectionView>({ required: true });

const TABS: { value: CollectionView; label: string; icon: string }[] = [
  { value: "documents", label: "Documents", icon: "i-lucide-file-text" },
  { value: "aggregations", label: "Aggregations", icon: "i-lucide-workflow" },
  { value: "indexes", label: "Indexes", icon: "i-lucide-key-round" },
];

/** Unique per instance, so ids never collide across connection pages. */
const baseId = useId();

function tabId(value: CollectionView): string {
  return `${baseId}-tab-${value}`;
}

function panelId(value: CollectionView): string {
  return `${baseId}-panel-${value}`;
}

const visitedViews = reactive(new Set<CollectionView>([view.value]));

watch(view, (current) => visitedViews.add(current));

const { setTabElement, handleTabKeydown } = useRovingTablist({
  tabCount: () => TABS.length,
  onSelect: selectTab,
});

function selectTab(index: number) {
  const tab = TABS[index];
  if (!tab) return;

  view.value = tab.value;
}
</script>

<template>
  <div>
    <div role="tablist" aria-label="Collection views" class="flex items-center border-b border-default">
      <button v-for="(tab, index) in TABS" :id="tabId(tab.value)" :key="tab.value"
        :ref="(element) => setTabElement(index, element)" type="button" role="tab"
        :aria-selected="view === tab.value" :aria-controls="panelId(tab.value)"
        :tabindex="view === tab.value ? 0 : -1" :class="[
          'flex cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
          view === tab.value
            ? 'border-primary text-highlighted'
            : 'border-transparent text-muted hover:text-highlighted',
        ]" @click="selectTab(index)" @keydown="handleTabKeydown($event, index)">
        <UIcon :name="tab.icon" class="size-4" aria-hidden="true" />
        {{ tab.label }}
      </button>
    </div>

    <!-- Class-hidden, not v-show: classes patch before slot children mount,
         so a panel revealed and filled in one render mounts its content
         visible — v-show flips display only after children, and editors
         that self-measure on mount (ShellSyntaxEditor) would read a 0 height. -->
    <div v-for="tab in TABS" :id="panelId(tab.value)" :key="tab.value" role="tabpanel"
      :aria-labelledby="tabId(tab.value)" :class="['pt-6', view !== tab.value && 'hidden']">
      <slot v-if="visitedViews.has(tab.value)" :name="tab.value" />
    </div>
  </div>
</template>
