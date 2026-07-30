export function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

/** 1536 → "1.5 KB"; below one KB the exact byte count shows ("512 B"). */
export function formatByteSize(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"] as const;

  let value = Math.max(0, bytes);
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  return `${unitIndex === 0 ? Math.round(value) : value.toFixed(1)} ${units[unitIndex]}`;
}

/** An ISO timestamp as a compact day ("Jan 3, 2026"). */
export function formatDay(isoTimestamp: string): string {
  return new Date(isoTimestamp).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
