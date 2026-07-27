const MIME_TYPES = {
  json: "application/json",
  csv: "text/csv",
} as const;

/** Save text as a file through a throwaway object-URL anchor. Client only. */
export function downloadTextFile(
  text: string,
  filename: string,
  format: keyof typeof MIME_TYPES,
) {
  const url = URL.createObjectURL(new Blob([text], { type: MIME_TYPES[format] }));

  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();

  URL.revokeObjectURL(url);
}
