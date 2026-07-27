<script setup lang="ts">
import type { ContextMenuItem } from "@nuxt/ui";
import type { UpdateDocumentRequest } from "#shared/types/database";
import type { FetchErrorLike } from "~/utils/fetch-error";
import type { QueryField } from "~/utils/query-shortcuts";

const props = defineProps<{
  /** One document in relaxed EJSON form ({$oid}, {$date}, ...). */
  document: Record<string, unknown>;
  view: "list" | "json";
  /** Known fields of the collection; autocomplete in the JSON editor. */
  fields: QueryField[];
  uri: string;
  db: string;
  collection: string;
}>();

const emit = defineEmits<{
  /** The user wants to clone this document. */
  clone: [];
  /** The user wants to delete this document (confirmation follows). */
  delete: [];
  /** The document was updated; the document list is stale. */
  updated: [];
  /** The context menu asked to filter by this field. */
  addToQuery: [path: string, value: unknown];
}>();

// The expansion channel is provided per card, so the toggle reaches every
// node of this document and nothing outside it.
const { expandAll, collapseAll } = provideDocumentTreeExpansion();

const listCommand = useDocumentListExpansion();

// An expand-all regime already in effect reaches cards mounted later
// (next page, refreshed results) through their initial state.
const allExpanded = ref(listCommand?.value?.action === "expand");

if (allExpanded.value) expandAll();

// The toolbar's expand/collapse-all flows through the card as if its own
// toggle was pressed, so the per-card button stays in sync and usable.
if (listCommand) {
  watch(listCommand, (command) => {
    if (!command) return;

    allExpanded.value = command.action === "expand";

    if (command.action === "expand") expandAll();
    else collapseAll();
  });
}

function toggleExpandAll() {
  if (allExpanded.value) collapseAll();
  else expandAll();

  allExpanded.value = !allExpanded.value;
}

const toast = useToast();

const { settings } = useSettings();

// --- Editing -------------------------------------------------------------

const session = provideDocumentEditSession(() => props.document);

/** The view the session started in — held by the card while editing, so
 * the global list/JSON toggle cannot desync the staged draft. */
const editView = ref<"list" | "json">("list");

const activeView = computed(() =>
  session.editing.value ? editView.value : props.view,
);

/** Shell text being edited in JSON view, and its starting point. */
const jsonDraftText = ref("");
const initialShellText = ref("");

const saving = ref(false);
const saveError = ref<string>();

const fieldPaths = computed(() => props.fields.map((field) => field.path));

function beginEditing() {
  editView.value = props.view;

  if (props.view === "json") {
    initialShellText.value = documentToShellText(props.document);
    jsonDraftText.value = initialShellText.value;
  }

  saveError.value = undefined;
  session.begin();
}

const editButton = useTemplateRef("editButton");

/**
 * Leaving edit mode unmounts the footer with the focused Cancel/Update
 * button; hand focus back to the Edit button (its action row reveals on
 * focus-within) instead of letting it drop to <body>. Focus taken by a
 * click elsewhere is left alone.
 */
async function restoreFocusToEditButton() {
  await nextTick();

  if (document.activeElement !== document.body) return;

  (editButton.value?.$el as HTMLElement | undefined)?.focus();
}

function cancelEditing() {
  session.end();
  saveError.value = undefined;
  restoreFocusToEditButton();
}

// The JSON text is an object literal in the query bar's grammar, so its
// normalizer doubles as the validator; "" (empty input) is not a document.
const normalizedJsonDraft = computed(() =>
  activeView.value === "json"
    ? normalizeQueryFilter(jsonDraftText.value)
    : undefined,
);

const canUpdate = computed(() =>
  activeView.value === "json"
    ? !!normalizedJsonDraft.value &&
      jsonDraftText.value !== initialShellText.value
    : session.dirty.value,
);

async function saveUpdate() {
  if (!canUpdate.value || saving.value) return;

  const documentText =
    activeView.value === "json"
      ? normalizedJsonDraft.value!
      : documentToShellText(session.draft.value);

  saving.value = true;
  saveError.value = undefined;

  try {
    await $fetch("/api/documents/update", {
      method: "POST",
      body: {
        uri: props.uri,
        db: props.db,
        collection: props.collection,
        id: props.document._id,
        document: documentText,
      } satisfies UpdateDocumentRequest,
    });

    session.end();
    restoreFocusToEditButton();
    emit("updated");
    toast.add({
      title: "Document updated",
      description: `_id: ${displayEjsonValue(props.document._id).text}`,
      icon: "i-lucide-check",
      color: "success",
    });
  } catch (error) {
    // Immutable _id, duplicate keys, connection loss — shown in the card.
    saveError.value = fetchErrorMessage(error as FetchErrorLike);
  } finally {
    saving.value = false;
  }
}

// --- Context menu --------------------------------------------------------

/** What the field tree shows: the staged draft while editing it. */
const displayedDocument = computed(() =>
  session.editing.value && activeView.value === "list"
    ? session.draft.value
    : props.document,
);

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
    ? { path, value: resolveFieldPath(displayedDocument.value, path) }
    : undefined;
}

/** Grouped: document actions, field actions (on a clicked row), view. */
const contextMenuItems = computed<ContextMenuItem[][]>(() => {
  const target = contextTarget.value;
  const label = target ? target.path.split(".").pop()! : "document";

  const documentActions: ContextMenuItem[] = [];

  if (!settings.value.readOnly) {
    documentActions.push({
      label: "Edit document",
      icon: "i-lucide-pencil",
      onSelect: beginEditing,
    });
  }

  documentActions.push({
    label: "Copy document",
    icon: "i-lucide-copy",
    onSelect: copyDocument,
  });

  if (!settings.value.readOnly) {
    documentActions.push(
      {
        label: "Clone document",
        icon: "i-lucide-copy-plus",
        onSelect: () => emit("clone"),
      },
      {
        label: "Delete document",
        icon: "i-lucide-trash-2",
        color: "error",
        onSelect: () => emit("delete"),
      },
    );
  }

  const fieldActions: ContextMenuItem[] = [];

  if (target) {
    // Shell text only helps for scalar leaves (ObjectId('...'), ...);
    // objects and arrays copy as JSON instead.
    if (!isExpandableEjson(target.value)) {
      fieldActions.push({
        label: `Copy ${label}`,
        icon: "i-lucide-copy",
        onSelect: () => copyToClipboard(valueToShellText(target.value), label),
      });
    }

    fieldActions.push(
      {
        label: `Copy ${label} and value`,
        icon: "i-lucide-clipboard-list",
        onSelect: () =>
          copyToClipboard(
            `${label}: ${valueToShellText(target.value)}`,
            `${label} and value`,
          ),
      },
      {
        label: "Copy as JSON",
        icon: "i-lucide-braces",
        onSelect: () =>
          copyToClipboard(
            JSON.stringify(target.value, null, 2),
            `${label} as JSON`,
          ),
      },
      {
        label: "Copy path",
        icon: "i-lucide-route",
        onSelect: () => copyToClipboard(target.path, "path"),
      },
      {
        label: `Add ${label} to query`,
        icon: "i-lucide-list-filter",
        onSelect: () => emit("addToQuery", target.path, target.value),
      },
    );
  } else {
    documentActions.push({
      label: "Copy as JSON",
      icon: "i-lucide-braces",
      onSelect: () =>
        copyToClipboard(
          JSON.stringify(displayedDocument.value, null, 2),
          "document as JSON",
        ),
    });
  }

  const viewActions: ContextMenuItem[] = [
    {
      label: allExpanded.value ? "Collapse all fields" : "Expand all fields",
      icon: allExpanded.value
        ? "i-lucide-chevrons-down-up"
        : "i-lucide-chevrons-up-down",
      onSelect: toggleExpandAll,
    },
  ];

  return [documentActions, fieldActions, viewActions].filter(
    (group) => group.length > 0,
  );
});

/** Shell-syntax copy of the whole document, same text the JSON editor shows. */
function copyDocument() {
  copyToClipboard(documentToShellText(props.document), "document");
}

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
         action it will perform, so no aria-pressed. While editing, the
         footer takes over and these stay hidden. -->
    <div v-if="!session.editing.value"
      class="absolute top-2 right-2 z-10 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
      <UButton v-if="!settings.readOnly" ref="editButton" icon="i-lucide-pencil" size="xs" color="neutral"
        variant="subtle" aria-label="Edit document" title="Edit document" @click="beginEditing" />
      <UButton icon="i-lucide-copy" size="xs" color="neutral" variant="subtle" aria-label="Copy document"
        title="Copy document to clipboard" @click="copyDocument" />
      <UButton v-if="!settings.readOnly" icon="i-lucide-copy-plus" size="xs" color="neutral" variant="subtle"
        aria-label="Clone document" title="Clone document" @click="emit('clone')" />
      <UButton v-if="!settings.readOnly" icon="i-lucide-trash-2" size="xs" color="neutral" variant="subtle"
        aria-label="Delete document" title="Delete document" @click="emit('delete')" />
      <UButton :icon="allExpanded ? 'i-lucide-chevrons-down-up' : 'i-lucide-chevrons-up-down'" size="xs"
        color="neutral" variant="subtle" :aria-label="allExpanded ? 'Collapse all fields' : 'Expand all fields'"
        :title="allExpanded ? 'Collapse all fields' : 'Expand all fields'" @click="toggleExpandAll" />
    </div>

    <!-- The JSON editor keeps the browser's own textarea context menu. -->
    <div v-if="session.editing.value && activeView === 'json'" class="p-4">
      <ShellObjectEditor v-model="jsonDraftText" :field-paths="fieldPaths" :invalid="!normalizedJsonDraft"
        :max-height-px="480" ariaLabel="Document" title="Cmd/Ctrl+Enter updates" @submit="saveUpdate" />
    </div>

    <UContextMenu v-else :items="contextMenuItems">
      <div @contextmenu.capture="captureContextTarget">
        <DocumentJson v-if="activeView === 'json'" :document="document" />
        <DocumentFields v-else :document="displayedDocument" />
      </div>
    </UContextMenu>

    <footer v-if="session.editing.value" class="space-y-3 border-t border-default p-3">
      <UAlert v-if="saveError" color="error" variant="subtle" icon="i-lucide-file-x"
        title="Could not update the document" :description="saveError" />

      <div class="flex flex-wrap items-center justify-end gap-2">
        <p class="mr-auto text-xs text-dimmed">
          {{
            activeView === "json"
              ? "Shell syntax, as in the query bar: ObjectId('…'), ISODate('…')."
              : "Click a name or value to edit it. Hover a row to add or delete fields."
          }}
        </p>
        <UButton color="neutral" variant="subtle" label="Cancel" @click="cancelEditing" />
        <UButton label="Update" :loading="saving" :disabled="!canUpdate" @click="saveUpdate" />
      </div>
    </footer>
  </article>
</template>
