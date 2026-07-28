import dayjs from "dayjs";
import englishLocale from "dayjs/locale/en";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);

// Short unit labels ("2 min ago", "1 hr ago") as a locale of their own —
// mutating the shared "en" locale would leak into every dayjs consumer.
// The third argument installs it without making it the default.
dayjs.locale(
  {
    ...englishLocale,
    name: "en-short",
    relativeTime: {
      future: "in %s",
      past: "%s ago",
      s: "a few seconds",
      m: "1 min",
      mm: "%d min",
      h: "1 hr",
      hh: "%d hr",
      d: "1 day",
      dd: "%d days",
      M: "1 month",
      MM: "%d months",
      y: "1 year",
      yy: "%d years",
    },
  },
  undefined,
  true,
);

export function formatRelativeTime(timestamp: number): string {
  const time = dayjs(timestamp).locale("en-short");

  if (dayjs().diff(time, "minute") < 1) return "just now";

  return time.fromNow();
}
