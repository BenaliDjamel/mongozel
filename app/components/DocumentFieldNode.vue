<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";

const props = withDefaults(
  defineProps<{
    name: string;
    /** Relaxed-EJSON value ({$oid}, {$date}, plain object/array, scalar). */
    value: unknown;
    /** Dot path from the document root; array elements use their index. */
    path: string;
    /** Path of the container holding this field; "" at the document root. */
    containerPath?: string;
    /** Whether the container is an array — entries have positions, not names. */
    inArray?: boolean;
    depth?: number;
  }>(),
  { containerPath: "", inArray: false, depth: 0 },
);

const expanded = useDocumentTreeExpansion();
const session = useDocumentEditSession();

const editing = computed(() => session?.editing.value ?? false);

const expandable = computed(() => isExpandableEjson(props.value));
const valueIsArray = computed(() => Array.isArray(props.value));
const display = computed(() => displayEjsonValue(props.value));

/** Long scalar values collapse to this many characters, as in Compass. */
const VALUE_PREVIEW_LENGTH = 120;

const fullValueShown = ref(false);

const valueIsTruncatable = computed(
  () => !expandable.value && display.value.text.length > VALUE_PREVIEW_LENGTH,
);

const valueText = computed(() => {
  if (!valueIsTruncatable.value || fullValueShown.value) {
    return display.value.text;
  }

  const preview = display.value.text.slice(0, VALUE_PREVIEW_LENGTH);

  // A truncated string keeps its closing quote, so it still reads as one.
  return display.value.text.startsWith('"') ? `${preview}…"` : `${preview}…`;
});

/** Child entries; array indices become names, as in Compass ("0:", "1:"). */
const childEntries = computed<[string, unknown][]>(() => {
  if (!expanded.value || !expandable.value) return [];

  if (Array.isArray(props.value)) {
    return props.value.map((item, index) => [String(index), item]);
  }

  return Object.entries(props.value as Record<string, unknown>);
});

function toggle() {
  expanded.value = !expanded.value;
}

// --- Editing -------------------------------------------------------------

/** The root _id is immutable in MongoDB: no rename, no edit, no delete. */
const isRootId = computed(() => props.path === "_id");

const nameEditable = computed(
  () => !!session && !props.inArray && !isRootId.value,
);
const valueEditable = computed(
  () => !!session && !expandable.value && !isRootId.value,
);
const deletable = computed(() => !isRootId.value);

const nameEditing = ref(false);
const nameDraft = ref("");

// The same ref name lands on the browse-mode and edit-mode variants of each
// control; only one branch renders at a time.
const nameButton = useTemplateRef<HTMLButtonElement>("nameButton");
const valueButton = useTemplateRef<HTMLButtonElement>("valueButton");

/**
 * Closing an inline editor unmounts the focused input; hand focus to the
 * control that replaced it so keyboard flows continue where they were. Only
 * focus dropped on <body> is reclaimed — a blur-commit means the user
 * already clicked something else, which must keep the focus it took.
 */
async function restoreFocus(target: "name" | "value") {
  await nextTick();

  if (document.activeElement !== document.body) return;

  if (target === "name") nameButton.value?.focus();
  else valueButton.value?.focus();
}

const trimmedNameDraft = computed(() => nameDraft.value.trim());

const nameInvalid = computed(() => {
  if (!nameEditing.value) return false;
  if (trimmedNameDraft.value === "") return true;
  if (trimmedNameDraft.value === props.name) return false;

  return !(
    session?.isNameAvailable(props.containerPath, trimmedNameDraft.value) ??
    true
  );
});

function startNameEdit() {
  if (!nameEditable.value || !session) return;

  // Clicking a property in browse mode starts the edit session right away.
  if (!session.editing.value) session.begin();

  nameDraft.value = props.name;
  nameEditing.value = true;
}

function commitName() {
  if (!nameEditing.value) return;

  if (trimmedNameDraft.value === props.name) {
    nameEditing.value = false;
    restoreFocus("name");
    return;
  }

  // While invalid, the editor stays open showing its error ring.
  if (nameInvalid.value || !session) return;

  nameEditing.value = false;
  session.rename(props.containerPath, props.name, trimmedNameDraft.value);

  // The renamed node remounts under its new key and must refocus itself.
  session.focusNameAt.value = props.containerPath
    ? `${props.containerPath}.${trimmedNameDraft.value}`
    : trimmedNameDraft.value;
}

function cancelNameEdit() {
  nameEditing.value = false;
  endSessionIfPristine();
  restoreFocus("name");
}

/** Escape from a session with nothing staged backs out of edit mode too,
 * so an accidental click never leaves the card stuck editing. */
function endSessionIfPristine() {
  if (!session || session.dirty.value || session.pendingAdd.value) return;

  session.end();
}

/** Tab: rename, then reopen the value editor — via the session, because a
 * changed name remounts this node and drops its local state. */
function commitNameThenEditValue() {
  if (!nameEditing.value) return;

  const newName = trimmedNameDraft.value;

  if (newName === props.name) {
    nameEditing.value = false;
    startValueEdit();
    return;
  }

  if (nameInvalid.value || !session) return;

  nameEditing.value = false;
  session.rename(props.containerPath, props.name, newName);
  session.focusValueAt.value = props.containerPath
    ? `${props.containerPath}.${newName}`
    : newName;
}

const valueEditing = ref(false);
const valueDraft = ref("");

const parsedValueDraft = computed(() =>
  valueEditing.value ? parseShellValue(valueDraft.value) : undefined,
);

/**
 * BSON type shown at the row's end while the session edits this document.
 * Live while the value editor is open, so retyping 42 as '42' announces the
 * String before it commits; undefined while the draft does not parse.
 */
const editedTypeName = computed(() => {
  if (valueEditing.value) {
    const parsed = parsedValueDraft.value;

    return parsed ? ejsonTypeName(parsed.value) : undefined;
  }

  return ejsonTypeName(props.value);
});

const valueInvalid = computed(
  () => valueEditing.value && parsedValueDraft.value === undefined,
);

function startValueEdit() {
  if (!valueEditable.value || !session) return;

  // Clicking a property in browse mode starts the edit session right away.
  if (!session.editing.value) session.begin();

  valueDraft.value = valueToShellText(props.value);
  valueEditing.value = true;
}

function commitValue() {
  if (!valueEditing.value) return;

  const parsed = parsedValueDraft.value;

  // While invalid, the editor stays open showing its error ring.
  if (!parsed || !session) return;

  valueEditing.value = false;
  session.setValue(props.containerPath, props.name, parsed.value);
  restoreFocus("value");
}

function cancelValueEdit() {
  valueEditing.value = false;
  endSessionIfPristine();
  restoreFocus("value");
}

// Leaving edit mode (cancel or save) closes any editor still open, so a
// later session cannot resurface stale draft text.
watch(editing, (isEditing) => {
  if (isEditing) return;

  nameEditing.value = false;
  valueEditing.value = false;
});

if (session) {
  const { focusValueAt, focusNameAt } = session;

  watch(
    () => focusValueAt.value,
    (target) => {
      if (target === undefined || target !== props.path) return;

      focusValueAt.value = undefined;
      startValueEdit();
    },
    { immediate: true },
  );

  // A committed rename remounted this node; take the focus handed over.
  watch(
    () => focusNameAt.value,
    (target) => {
      if (target === undefined || target !== props.path) return;

      focusNameAt.value = undefined;
      restoreFocus("name");
    },
    { immediate: true },
  );
}

function removeSelf() {
  session?.remove(props.containerPath, props.name);
}

const addAfterLabel = computed(() =>
  props.inArray ? `Add item after ${props.name}` : `Add field after ${props.name}`,
);

function requestAddAfter() {
  session?.requestAdd({
    containerPath: props.containerPath,
    afterSegment: props.name,
    containerIsArray: props.inArray,
  });
}

function requestAddInside() {
  if (!session) return;

  // The new row renders among the children, which a collapsed node hides.
  expanded.value = true;
  session.requestAdd({
    containerPath: props.path,
    containerIsArray: valueIsArray.value,
  });
}

/** Expandable rows choose between a new entry inside or a sibling after. */
const addMenuItems = computed<DropdownMenuItem[]>(() => [
  {
    label: valueIsArray.value
      ? `Add item to ${props.name}`
      : `Add field to ${props.name}`,
    icon: "i-lucide-corner-down-right",
    onSelect: requestAddInside,
  },
  {
    label: addAfterLabel.value,
    icon: "i-lucide-circle-plus",
    onSelect: requestAddAfter,
  },
]);

/** The "new field" row when it targets this node's children. */
const pendingInChildren = computed(() => {
  const pending = session?.pendingAdd.value;

  return pending?.containerPath === props.path ? pending : undefined;
});
</script>

<template>
  <!-- data-field-path feeds the card's context menu (copy field/path). -->
  <div :data-field-path="path">
    <div class="group/row flex items-start">
      <!-- Edit-mode gutter: delete and add, revealed per row like Compass. -->
      <div v-if="editing"
        class="flex w-11 shrink-0 items-center justify-end gap-0.5 pr-1 opacity-0 transition-opacity group-hover/row:opacity-100 focus-within:opacity-100">
        <button v-if="deletable" type="button" :aria-label="`Delete ${name}`" :title="`Delete ${name}`"
          class="flex size-5 cursor-pointer items-center justify-center rounded text-dimmed hover:bg-elevated hover:text-error"
          @click="removeSelf">
          <UIcon name="i-lucide-trash-2" class="size-3.5" />
        </button>
        <span v-else class="size-5" aria-hidden="true" />

        <UDropdownMenu v-if="expandable" :items="addMenuItems">
          <button type="button" :aria-label="`Add a field near ${name}`" title="Add…"
            class="flex size-5 cursor-pointer items-center justify-center rounded text-dimmed hover:bg-elevated hover:text-highlighted">
            <UIcon name="i-lucide-plus" class="size-3.5" />
          </button>
        </UDropdownMenu>
        <button v-else type="button" :aria-label="addAfterLabel" :title="addAfterLabel"
          class="flex size-5 cursor-pointer items-center justify-center rounded text-dimmed hover:bg-elevated hover:text-highlighted"
          @click="requestAddAfter">
          <UIcon name="i-lucide-plus" class="size-3.5" />
        </button>
      </div>

      <!-- Browsing: the whole row toggles expansion. Also the nameButton
           target: cancelling an expandable field's name editor can end a
           pristine session, and this row is what replaces the editor. -->
      <button v-if="expandable && !editing" ref="nameButton" type="button" :aria-expanded="expanded"
        class="flex min-w-0 flex-1 items-start gap-1.5 rounded text-left hover:bg-elevated/60"
        :style="{ paddingLeft: `${depth}rem` }" @click="toggle">
        <UIcon :name="expanded ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
          class="mt-0.5 size-3.5 shrink-0 text-dimmed" />
        <span class="shrink-0 text-doc-key">{{ name }} :</span>
        <span :class="display.colorClass" class="break-all whitespace-pre-wrap">{{ display.text }}</span>
      </button>

      <div v-else-if="!editing" class="flex min-w-0 flex-1 items-start gap-1.5" :style="{ paddingLeft: `${depth}rem` }">
        <span class="size-3.5 shrink-0" aria-hidden="true" />

        <!-- One click on a name or value starts the edit session on it. -->
        <button v-if="nameEditable" ref="nameButton" type="button" :title="`Rename ${name}`"
          class="-mx-0.5 shrink-0 cursor-pointer rounded-sm px-0.5 text-doc-key hover:bg-elevated hover:ring-1 hover:ring-accented"
          @click="startNameEdit">{{ name }}</button>
        <span v-else class="shrink-0 text-doc-key">{{ name }}</span>

        <span class="shrink-0 text-doc-key">:</span>

        <!-- The toggle lives inside the value span, so it flows right after the
             last character instead of floating at the card's right edge. -->
        <span :class="display.colorClass" class="min-w-0 break-all whitespace-pre-wrap"><button v-if="valueEditable"
            ref="valueButton" type="button" :title="`Edit ${name} value`"
            class="-mx-0.5 cursor-pointer rounded-sm px-0.5 text-left break-all whitespace-pre-wrap hover:bg-elevated hover:ring-1 hover:ring-accented"
            @click="startValueEdit">{{ valueText }}</button><template v-else>{{ valueText
            }}</template><button v-if="valueIsTruncatable" type="button" :aria-expanded="fullValueShown"
            :aria-label="`${fullValueShown ? 'Show less of' : 'Show full'} ${name} value`"
            :title="fullValueShown ? 'Show less' : `Show all ${formatNumber(display.text.length)} characters`"
            class="ms-1.5 inline-flex h-4 items-center rounded-sm bg-elevated px-1.5 align-text-bottom text-dimmed transition-colors hover:bg-accented hover:text-highlighted"
            @click="fullValueShown = !fullValueShown">
            <UIcon :name="fullValueShown ? 'i-lucide-chevron-up' : 'i-lucide-ellipsis'" class="size-3" />
          </button></span>
      </div>

      <!-- Editing: chevron, name and value are each their own control. -->
      <div v-else class="flex min-w-0 flex-1 items-start gap-1.5" :style="{ paddingLeft: `${depth}rem` }">
        <button v-if="expandable" type="button" :aria-expanded="expanded"
          :aria-label="`${expanded ? 'Collapse' : 'Expand'} ${name}`"
          class="mt-0.5 shrink-0 cursor-pointer rounded text-dimmed hover:text-highlighted" @click="toggle">
          <UIcon :name="expanded ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'" class="size-3.5" />
        </button>
        <span v-else class="size-3.5 shrink-0" aria-hidden="true" />

        <DocumentInlineEdit v-if="nameEditing" v-model="nameDraft" :invalid="nameInvalid" :ariaLabel="`Rename ${name}`"
          :title="nameInvalid ? 'Needs a name no sibling field uses' : undefined" @commit="commitName"
          @cancel="cancelNameEdit" @next="commitNameThenEditValue" />
        <button v-else-if="nameEditable" ref="nameButton" type="button" :title="`Rename ${name}`"
          class="-mx-0.5 shrink-0 cursor-pointer rounded-sm px-0.5 text-doc-key hover:bg-elevated hover:ring-1 hover:ring-accented"
          @click="startNameEdit">{{ name }}</button>
        <span v-else class="shrink-0 text-doc-key">{{ name }}</span>

        <span class="shrink-0 text-doc-key">:</span>

        <DocumentInlineEdit v-if="valueEditing" v-model="valueDraft" :invalid="valueInvalid"
          :ariaLabel="`Edit ${name} value`" title="Shell syntax: 'text', 42, true, ObjectId('…')" @commit="commitValue"
          @cancel="cancelValueEdit" @next="commitValue" />
        <button v-else-if="valueEditable" ref="valueButton" type="button" :class="display.colorClass"
          :title="`Edit ${name} value`"
          class="-mx-0.5 min-w-0 cursor-pointer rounded-sm px-0.5 text-left break-all whitespace-pre-wrap hover:bg-elevated hover:ring-1 hover:ring-accented"
          @click="startValueEdit">{{ valueText }}</button>
        <span v-else :class="display.colorClass" class="break-all whitespace-pre-wrap">{{ display.text }}</span>

        <!-- "—" while the draft does not parse, so the row never jumps. -->
        <span :title="`${name} type`"
          class="ml-auto shrink-0 pl-3 font-mono text-[10px] leading-5 text-dimmed">{{ editedTypeName ?? "—" }}</span>
      </div>
    </div>

    <template v-if="expanded">
      <template v-for="[childName, childValue] in childEntries" :key="childName">
        <DocumentFieldNode :name="childName" :value="childValue" :path="`${path}.${childName}`" :container-path="path"
          :in-array="valueIsArray" :depth="depth + 1" />
        <DocumentPendingFieldRow v-if="pendingInChildren && pendingInChildren.afterSegment === childName"
          :depth="depth + 1" />
      </template>

      <DocumentPendingFieldRow v-if="pendingInChildren && pendingInChildren.afterSegment === undefined"
        :depth="depth + 1" />
    </template>
  </div>
</template>
