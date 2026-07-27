import type { ComputedRef, InjectionKey, Ref } from "vue";

/** Where the "new field" row sits while the user fills it in. */
export interface PendingFieldPosition {
  /** Dot path of the receiving container; "" is the document root. */
  containerPath: string;
  /** Sibling segment the new entry follows; appended when absent. */
  afterSegment?: string;
  /** Array containers take unnamed items; objects take named fields. */
  containerIsArray: boolean;
}

export interface DocumentEditSession {
  /** Whether the card is in edit mode; drives the whole editing UI. */
  editing: Ref<boolean>;
  /** Working copy of the document; every operation replaces it whole. */
  draft: Ref<Record<string, unknown>>;
  /** Whether the draft differs from the document as editing began. */
  dirty: ComputedRef<boolean>;
  /** The one "new field" row currently open, if any. */
  pendingAdd: Ref<PendingFieldPosition | undefined>;
  /** Path whose value editor should open next — set when a rename hands
   * focus on, because the renamed node remounts and loses local state. */
  focusValueAt: Ref<string | undefined>;
  /** Path whose name control should take focus next — set when a rename
   * commits, because the renamed node remounts and cannot refocus itself. */
  focusNameAt: Ref<string | undefined>;
  begin(): void;
  end(): void;
  rename(containerPath: string, name: string, newName: string): void;
  setValue(containerPath: string, segment: string, value: unknown): void;
  remove(containerPath: string, segment: string): void;
  isNameAvailable(containerPath: string, name: string): boolean;
  requestAdd(position: PendingFieldPosition): void;
  commitAdd(name: string | undefined, value: unknown): void;
  cancelAdd(): void;
}

/** Symbol key keeps the channel private to this provide/use pair. */
const SESSION_KEY: InjectionKey<DocumentEditSession> = Symbol(
  "document-edit-session",
);

/**
 * Per-card editing state for one document, shared with every field node
 * below the card. Edits are staged in a draft and only reach the database
 * when the card saves; `end()` (cancel or after a save) discards the stage.
 */
export function provideDocumentEditSession(
  document: () => Record<string, unknown>,
): DocumentEditSession {
  const editing = ref(false);
  const draft = ref<Record<string, unknown>>({});
  const pendingAdd = ref<PendingFieldPosition>();
  const focusValueAt = ref<string>();
  const focusNameAt = ref<string>();

  /** The document's JSON as editing began; the dirty check compares to it. */
  let originalJson = "";

  const dirty = computed(
    () => editing.value && JSON.stringify(draft.value) !== originalJson,
  );

  function begin() {
    // The document prop is reactive; the JSON round-trip both deep-copies
    // it and drops the proxy, leaving plain data the draft can own.
    originalJson = JSON.stringify(document());
    draft.value = JSON.parse(originalJson);
    pendingAdd.value = undefined;
    focusValueAt.value = undefined;
    focusNameAt.value = undefined;
    editing.value = true;
  }

  function end() {
    editing.value = false;
    pendingAdd.value = undefined;
    focusValueAt.value = undefined;
    focusNameAt.value = undefined;
  }

  function rename(containerPath: string, name: string, newName: string) {
    draft.value = renameDocumentField(
      draft.value,
      containerPath,
      name,
      newName,
    );
    pendingAdd.value = undefined;
  }

  function setValue(containerPath: string, segment: string, value: unknown) {
    draft.value = setDocumentFieldValue(
      draft.value,
      containerPath,
      segment,
      value,
    );
  }

  function remove(containerPath: string, segment: string) {
    draft.value = removeDocumentField(draft.value, containerPath, segment);

    // The open "new field" row may have been anchored to what just moved.
    pendingAdd.value = undefined;
  }

  function isNameAvailable(containerPath: string, name: string): boolean {
    return fieldNameAvailable(draft.value, containerPath, name);
  }

  function requestAdd(position: PendingFieldPosition) {
    pendingAdd.value = position;
  }

  function commitAdd(name: string | undefined, value: unknown) {
    const position = pendingAdd.value;

    if (!position) return;

    if (
      !position.containerIsArray &&
      (!name || !isNameAvailable(position.containerPath, name))
    ) {
      return;
    }

    draft.value = insertDocumentField(
      draft.value,
      position.containerPath,
      position.containerIsArray ? undefined : name,
      value,
      position.afterSegment,
    );
    pendingAdd.value = undefined;
  }

  function cancelAdd() {
    pendingAdd.value = undefined;
  }

  const session: DocumentEditSession = {
    editing,
    draft,
    dirty,
    pendingAdd,
    focusValueAt,
    focusNameAt,
    begin,
    end,
    rename,
    setValue,
    remove,
    isNameAvailable,
    requestAdd,
    commitAdd,
    cancelAdd,
  };

  provide(SESSION_KEY, session);

  return session;
}

/** The surrounding card's edit session; undefined outside one. */
export function useDocumentEditSession(): DocumentEditSession | undefined {
  return inject(SESSION_KEY, undefined);
}
