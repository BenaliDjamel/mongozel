export function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

/** "3 documents", "1 index" — count and noun agreed in number. */
export function formatCount(
  count: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return `${formatNumber(count)} ${count === 1 ? singular : plural}`;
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

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const MONTH = 30 * DAY;
const YEAR = 365 * DAY;

/** A past timestamp as a compact age: "just now", "5 min ago", "3 days ago". */
export function formatRelativeTime(timestamp: number): string {
  const elapsed = Date.now() - timestamp;

  if (elapsed < MINUTE) return "just now";
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} min ago`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)} hr ago`;
  if (elapsed < MONTH) return `${formatCount(Math.floor(elapsed / DAY), "day")} ago`;
  if (elapsed < YEAR) return `${formatCount(Math.floor(elapsed / MONTH), "month")} ago`;

  return `${formatCount(Math.floor(elapsed / YEAR), "year")} ago`;
}
