import { EJSON } from "bson";

/**
 * The parsed replacement document with the stored document's BSON scalar
 * types grafted back onto every value the user left unchanged.
 *
 * The client edits documents in relaxed EJSON, which has a single number
 * type — so a replacement parsed from its shell text cannot say Int32 vs
 * Long vs Double, and a plain replaceOne would rewrite the numeric type of
 * every field, touched or not. Two values with the same relaxed text are
 * indistinguishable to the user, hence unchanged: keep the stored one.
 * Changed values keep their parsed form (shell syntax like NumberLong('…')
 * still gives explicit control).
 *
 * Renamed fields and shifted array elements have no stored counterpart at
 * their path and keep their parsed types — an accepted limit of this walk.
 */
export function withStoredBsonTypes(parsed: unknown, stored: unknown): unknown {
  const parsedText = relaxedText(parsed);

  if (parsedText !== undefined && parsedText === relaxedText(stored)) {
    return stored;
  }

  if (Array.isArray(parsed) && Array.isArray(stored)) {
    return parsed.map((element, index) =>
      index < stored.length
        ? withStoredBsonTypes(element, stored[index])
        : element,
    );
  }

  if (isLiveBsonDocument(parsed) && isLiveBsonDocument(stored)) {
    return Object.fromEntries(
      Object.entries(parsed).map(([name, value]) => [
        name,
        name in stored ? withStoredBsonTypes(value, stored[name]) : value,
      ]),
    );
  }

  // A changed leaf, or a changed shape: the user's new value wins.
  return parsed;
}

/** Plain subdocuments of a live BSON tree recurse; BSON scalar instances
 * (ObjectId, Long, Binary, ...), Dates and regexes are leaves even though
 * they are objects. Distinct from csv.ts's wrapper check of the same idea:
 * this one sees driver values, not EJSON. */
function isLiveBsonDocument(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function relaxedText(value: unknown): string | undefined {
  try {
    return EJSON.stringify(value as never, { relaxed: true });
  } catch {
    // Unserializable value — treat it as changed rather than fail the save.
    return undefined;
  }
}
