export type DocumentsViewMode = "list" | "json";

/**
 * Viewing preferences of the documents view. Preferences, not per-collection
 * state: shared across collections and tabs.
 */
export function useDocumentsViewPreferences() {
  const pageSize = useState<number>("documents-page-size", () => 25);

  /** Compass-style field list vs raw JSON. */
  const view = useState<DocumentsViewMode>("documents-view-mode", () => "list");

  return { pageSize, view };
}
