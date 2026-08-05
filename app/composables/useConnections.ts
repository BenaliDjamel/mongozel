import type { ParsedConnectionUri } from "~/utils/connection-uri";

/** A recently used connection, as shown in the list and persisted to localStorage. */
export interface SavedConnection {
  id: string;
  name: string;
  host: string;
  /** Full connection string, sent to the server to connect. May contain credentials. */
  uri: string;
  lastUsedAt: number;
  /**
   * Set when the user disconnected. It outlives the tab on purpose: a
   * workspace URL kept in a bookmark, the history or a paste must not reopen
   * a cluster the user closed. Any deliberate use clears it.
   */
  disconnected?: boolean;
}

export type SaveResult =
  | { ok: true; connection: SavedConnection }
  | { ok: false; error: string };

const STORAGE_KEY = "mongozel:recent-connections";
const STATE_KEY = "recent-connections";

function isSavedConnection(value: unknown): value is SavedConnection {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;

  return (
    typeof record.id === "string" &&
    typeof record.name === "string" &&
    typeof record.host === "string" &&
    typeof record.uri === "string" &&
    typeof record.lastUsedAt === "number" &&
    Number.isFinite(record.lastUsedAt) &&
    (record.disconnected === undefined ||
      typeof record.disconnected === "boolean")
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
 * localStorage. Self-loads on first use.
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

  function findConnection(id: string) {
    return connections.value.find((candidate) => candidate.id === id);
  }

  function bump(connection: SavedConnection) {
    connection.lastUsedAt = Date.now();
    // Reaching for a connection is connecting to it, whatever closed it before.
    connection.disconnected = false;
    persist();
  }

  /**
   * Mark a connection as just used: it moves to the top of recency order and
   * counts as connected again. No-op for unknown ids.
   */
  function touch(id: string) {
    const connection = findConnection(id);

    if (connection) bump(connection);
  }

  /**
   * Record that the user closed a connection, so nothing opens its cluster
   * again until they ask. No-op for unknown ids.
   */
  function markDisconnected(id: string) {
    const connection = findConnection(id);

    if (!connection) return;

    connection.disconnected = true;
    persist();
  }

  /** Save a connection from a URI: creates it, or bumps the existing one with the same host. */
  function save(uri: string): SaveResult {
    let parsed: ParsedConnectionUri;

    try {
      parsed = parseConnectionUri(uri);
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
    markDisconnected,
    remove,
  };
}
