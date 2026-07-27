/** A recently used connection, as shown in the list and persisted to localStorage. */
export interface SavedConnection {
  id: string;
  name: string;
  host: string;
  /** Full connection string, sent to the server to connect. May contain credentials. */
  uri: string;
  lastUsedAt: number;
}

export type SaveResult =
  | { ok: true; connection: SavedConnection }
  | { ok: false; error: string };

const STORAGE_KEY = "mongozel:recent-connections";
const STATE_KEY = "recent-connections";

/**
 * Derive a display name, host and normalized URI from a connection string.
 * Accepts full mongodb:// and mongodb+srv:// URIs as well as bare hosts such
 * as "localhost", "127.0.0.1:27017" or "host1:27017,host2:27017" (bare hosts
 * are normalized to a mongodb:// URI so the server can connect with them).
 * For multi-host replica-set lists the full comma-separated host list is kept
 * as `host` and `name` derives from the first host.
 * @throws {Error} when the scheme is not mongodb or no host is present.
 *
 * Hand-rolled on purpose: new URL() rejects multi-host mongodb URIs
 * ("mongodb://h1:27017,h2:27018/..." is an Invalid URL to the WHATWG parser
 * because the comma breaks port parsing). This only extracts a display
 * name/host — it is not a full connection-string parser.
 */
function parseUri(raw: string): Pick<SavedConnection, "name" | "host" | "uri"> {
  const uri = raw.trim();
  const scheme = /^mongodb(?:\+srv)?:\/\//i.exec(uri);
  if (!scheme && /^\S+:\/\//.test(uri)) {
    throw new Error(
      "Connection string must start with mongodb:// or mongodb+srv://",
    );
  }

  // No scheme means a bare host — treat it as an implicit mongodb:// URI.
  const rest = scheme ? uri.slice(scheme[0].length) : uri;
  const end = rest.search(/[/?#]/); // authority ends at the first /, ? or #

  let host = end === -1 ? rest : rest.slice(0, end);
  const at = host.lastIndexOf("@"); // userinfo delimiter, bounded to the authority

  if (at !== -1) {
    host = host.slice(at + 1);
  }

  host = host.toLowerCase();
  if (!host) {
    throw new Error("Connection string is missing a host.");
  }

  if (/\s/.test(host)) {
    throw new Error("Connection string host must not contain whitespace.");
  }

  return { name: deriveName(host), host, uri: scheme ? uri : `mongodb://${uri}` };
}

/** Human-friendly display name from the host part of a mongodb URI. */
function deriveName(host: string): string {
  const first = host.split(",")[0]!; // first host of a replica-set list
  const ipv6 = /^\[([^\]]+)\]/.exec(first);
  if (ipv6) return ipv6[1]!; // "[::1]:27017" -> "::1"

  const bare = first.replace(/:\d+$/, ""); // strip ":<port>"
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(bare)) return bare; // keep full IPv4: "127.0.0.1"
  
  return bare.split(".")[0] || host; // "cluster0.example.net" -> "cluster0"
}

function isSavedConnection(value: unknown): value is SavedConnection {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;

  return (
    typeof record.id === "string" &&
    typeof record.name === "string" &&
    typeof record.host === "string" &&
    typeof record.uri === "string" &&
    typeof record.lastUsedAt === "number" &&
    Number.isFinite(record.lastUsedAt)
  );
}

/**
 * Records saved before `uri` existed get one derived from their host; fake
 * seed connections persisted by earlier versions are dropped (null fails
 * validation, which removes the entry and self-heals the storage).
 */
function migrate(value: unknown): unknown {
  const record = value as { id?: unknown; host?: unknown } | null;

  if (typeof record?.id === "string" && record.id.startsWith("seed-")) {
    return null;
  }

  if (
    typeof value === "object" &&
    value !== null &&
    !("uri" in value) &&
    typeof record?.host === "string"
  ) {
    return { ...value, uri: `mongodb://${record.host}` };
  }

  return value;
}

/**
 * Recent-connections store, shared app-wide via useState and persisted to
 * localStorage. Self-loads on the client; the server render always sees an
 * empty list, so render the list inside <ClientOnly>.
 */
export function useConnections() {
  const { items: connections, persist } = usePersistedList(
    STATE_KEY,
    STORAGE_KEY,
    isSavedConnection,
    migrate,
  );

  /** Recent connections, most recently used first. */
  const sortedConnections = computed(() =>
    [...connections.value].sort((a, b) => b.lastUsedAt - a.lastUsedAt),
  );

  function bump(connection: SavedConnection) {
    connection.lastUsedAt = Date.now();
    persist();
  }

  /** Mark a connection as just used, moving it to the top of recency order. No-op for unknown ids. */
  function touch(id: string) {
    const connection = connections.value.find((candidate) => candidate.id === id);

    if (connection) bump(connection);
  }

  /** Save a connection from a URI: creates it, or bumps the existing one with the same host. */
  function save(uri: string): SaveResult {
    let parsed: Pick<SavedConnection, "name" | "host" | "uri">;

    try {
      parsed = parseUri(uri);
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }

    const existing = connections.value.find(
      (connection) => connection.host.toLowerCase() === parsed.host,
    );

    if (existing) {
      // Same host, but credentials or options may have changed.
      existing.uri = parsed.uri;
      bump(existing);

      return { ok: true, connection: existing };
    }

    const connection: SavedConnection = {
      id: `conn-${crypto.randomUUID()}`,
      ...parsed,
      lastUsedAt: Date.now(),
    };

    connections.value.push(connection);
    persist();

    return { ok: true, connection };
  }

  /** Delete a saved connection by id. No-op for unknown ids. */
  function remove(id: string) {
    connections.value = connections.value.filter(
      (connection) => connection.id !== id,
    );
    persist();
  }

  return {
    connections: readonly(connections),
    sortedConnections,
    save,
    touch,
    remove,
  };
}
