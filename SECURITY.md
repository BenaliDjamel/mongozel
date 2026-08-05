# Security Policy

## Reporting a vulnerability

Please do not open a public issue for security problems. Instead, use GitHub's
private vulnerability reporting — **Security → Report a vulnerability** on this
repository — or email <djamelbenalidev@gmail.com>.

Reports are read and answered on a best-effort basis. Please include the
version you tested, reproduction steps, and what an attacker gains.

## Supported versions

Only the latest released version receives security fixes.

## What counts as a vulnerability

Mongozel is, by design, a server-side proxy to any MongoDB the host can reach.
Its security model rests on these invariants — a way to break any of them from
the outside is a vulnerability:

- When `MONGOZEL_PASSWORD` is set, no API route except `GET /api/health` is
  reachable without a valid session.
- When `MONGOZEL_READONLY` is set, every write operation (document inserts,
  updates, deletes; index creates and drops) is rejected.
- Connection URIs — which may carry database credentials — travel in POST
  bodies only and are never written to URLs, cache keys, or logs. The server
  stores nothing between requests.

An unauthenticated instance being able to reach any database the host can
reach is not a vulnerability — it is the documented reason to set
`MONGOZEL_PASSWORD` for anything beyond localhost (see the
[security notes in the README](README.md#security-notes)).
