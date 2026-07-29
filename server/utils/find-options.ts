import type { Document, Sort } from "mongodb";

/**
 * The shell-syntax find options the query bar sends, parsed once for both
 * find and export. Fields arrive already trimmed by the request schema;
 * empty means "match all" for the filter and driver defaults for the rest.
 */
export function parseFindOptions(body: {
  filter?: string;
  project?: string;
  sort?: string;
}): {
  filter: Record<string, unknown>;
  projection: Document | undefined;
  sort: Sort | undefined;
} {
  const filter = body.filter
    ? parseShellObjectOrBadRequest(body.filter, "query filter")
    : {};

  const projection = body.project
    ? (parseShellObjectOrBadRequest(body.project, "projection") as Document)
    : undefined;

  const sort = body.sort
    ? (parseShellObjectOrBadRequest(body.sort, "sort") as Sort)
    : undefined;

  return { filter, projection, sort };
}
