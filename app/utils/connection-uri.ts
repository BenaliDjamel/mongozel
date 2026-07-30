/** What a connection string parses into, for display and connecting. */
export interface ParsedConnectionUri {
  /** Human-friendly display name, derived from the first host. */
  name: string;
  /** Authority host list, lowercased ("host1:27017,host2:27017"). */
  host: string;
  /** The URI to connect with; bare hosts gain the mongodb:// scheme. */
  uri: string;
}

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
export function parseConnectionUri(raw: string): ParsedConnectionUri {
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
