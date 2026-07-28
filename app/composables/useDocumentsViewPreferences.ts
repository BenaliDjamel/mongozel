export type DocumentsViewMode = "list" | "json";

const DEFAULT_PAGE_SIZE = 25;

/** Options of the page-size picker; the first is the default. */
export const DOCUMENTS_PAGE_SIZES = [DEFAULT_PAGE_SIZE, 100, 500];

/**
 * Viewing preferences of the documents view. Preferences, not per-collection
 * state: shared across collections and tabs.
 */
export function useDocumentsViewPreferences() {
  const pageSize = useState<number>(
    "documents-page-size",
    () => DEFAULT_PAGE_SIZE,
  );

  /** Compass-style field list vs raw JSON. */
  const view = useState<DocumentsViewMode>("documents-view-mode", () => "list");

  return { pageSize, view };
}
