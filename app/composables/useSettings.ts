/** App-wide preferences, set in the settings modal. */
export interface AppSettings {
  /** Strictly read operations: every insert/edit/clone/delete affordance
   * is removed while this is on. */
  readOnly: boolean;
  /** Sort applied when a query bar run has no explicit sort of its own. */
  defaultSort: "server" | "id-ascending" | "id-descending";
}

const STORAGE_KEY = "mongozel:settings";
const STATE_KEY = "app-settings";

const DEFAULT_SETTINGS: AppSettings = {
  readOnly: false,
  defaultSort: "server",
};

const DEFAULT_SORT_TEXT: Record<AppSettings["defaultSort"], string> = {
  server: "",
  "id-ascending": "{ _id: 1 }",
  "id-descending": "{ _id: -1 }",
};

/** Stored values validated field by field; anything off falls to default. */
function sanitize(value: unknown): AppSettings {
  const record = (value ?? {}) as Record<string, unknown>;

  return {
    readOnly:
      typeof record.readOnly === "boolean"
        ? record.readOnly
        : DEFAULT_SETTINGS.readOnly,
    defaultSort:
      record.defaultSort === "id-ascending" ||
      record.defaultSort === "id-descending" ||
      record.defaultSort === "server"
        ? record.defaultSort
        : DEFAULT_SETTINGS.defaultSort,
  };
}

/**
 * App settings shared via useState and persisted to localStorage. The
 * server render sees the defaults, so gate read-only-dependent UI behind
 * <ClientOnly> where flicker would matter (the app shell already is).
 */
export function useSettings() {
  const settings = useState<AppSettings>(STATE_KEY, () => ({
    ...DEFAULT_SETTINGS,
  }));
  const loaded = useState(`${STATE_KEY}:loaded`, () => false);

  // Self-initialize once per app on the client. The flag is set before the
  // read so a failing attempt is never retried in a loop.
  if (import.meta.client && !loaded.value) {
    loaded.value = true;

    try {
      const raw = localStorage.getItem(STORAGE_KEY);

      if (raw !== null) settings.value = sanitize(JSON.parse(raw));
    } catch {
      // Storage unavailable or corrupt — keep the defaults.
    }
  }

  function update(patch: Partial<AppSettings>) {
    settings.value = { ...settings.value, ...patch };

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings.value));
    } catch {
      // Storage unavailable — the change lasts for the session only.
    }
  }

  /** The default sort as query bar shell text; "" when the server decides. */
  const defaultSortText = computed(
    () => DEFAULT_SORT_TEXT[settings.value.defaultSort],
  );

  return { settings, update, defaultSortText };
}
