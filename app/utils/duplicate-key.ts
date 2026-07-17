/**
 * The field name a MongoDB E11000 message blames, e.g.
 * 'E11000 ... index: email_1 dup key: { email: "x@y.z" }' -> "email".
 * Undefined for any other error.
 */
export function duplicateKeyFieldOf(message: string): string | undefined {
  return /dup key: \{ "?([\w.$]+)"?:/.exec(message)?.[1];
}

/**
 * Range of `field`'s value inside shell-syntax document text, so the editor
 * can select exactly what a unique index rejected. Quote-aware: a quoted
 * value ends at its closing quote (emails often contain none of , } \n but
 * other strings may), anything else at the next comma, newline or brace.
 */
export function fieldValueRangeIn(
  text: string,
  field: string,
): { start: number; end: number } | undefined {
  const escapedField = field.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const keyPattern = new RegExp(
    `(?:^|[{,\\n])\\s*['"]?${escapedField}['"]?\\s*:\\s*`,
  );
  const match = keyPattern.exec(text);
  if (!match) return undefined;

  const start = match.index + match[0].length;
  const quote = text[start];

  if (quote === "'" || quote === '"') {
    for (let index = start + 1; index < text.length; index += 1) {
      if (text[index] === "\\") {
        index += 1; // skip the escaped character
      } else if (text[index] === quote) {
        return { start, end: index + 1 };
      }
    }

    return { start, end: text.length }; // unterminated string: to the end
  }

  const stop = /[,\n}]/.exec(text.slice(start));

  return { start, end: stop ? start + stop.index : text.length };
}
