# Mongozel

Mongozel is a self-hostable MongoDB GUI (Compass-style) built with Nuxt 4, Vue 3, Nuxt UI 4, and Tailwind CSS 4. You run one small web server; connections are stored in your browser and MongoDB is reached server-side, so it also works for databases that are only reachable from the host Mongozel runs on.

## Self-hosting with Docker

```sh
MONGOZEL_PASSWORD=change-me docker compose up -d --build
```

Then open http://localhost:3000 and sign in with the password.

To also start a local MongoDB to play with, enable the `with-mongodb` profile and connect to `mongodb://mongodb:27017` from the UI (the driver runs inside the Mongozel container, so the compose service name resolves):

```sh
MONGOZEL_PASSWORD=change-me docker compose --profile with-mongodb up -d --build
```

Or build and run the image directly:

```sh
docker build -t mongozel .
docker run -d -p 3000:3000 -e MONGOZEL_PASSWORD=change-me mongozel
```

### Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `MONGOZEL_PASSWORD` | *(empty)* | When set, the whole app sits behind a login page; sessions last 7 days. When empty, there is no authentication. |
| `NITRO_PORT` | `3000` | Port the server listens on. |

### Security notes

- **Set `MONGOZEL_PASSWORD` for anything beyond localhost.** Without it, anyone who can reach the port can proxy through Mongozel to any MongoDB the host can reach.
- Terminate TLS in front of Mongozel (Caddy, nginx, Traefik) when exposing it beyond your machine — the login password and connection strings travel in request bodies.
- Connection strings are kept in your browser's storage and sent in POST bodies only; the server stores nothing.
- `GET /api/health` is unauthenticated and suits container health checks and reverse-proxy probes.
- Changing `MONGOZEL_PASSWORD` invalidates all existing sessions.

## Self-hosting without Docker

Requires Node.js 20+:

```sh
npm ci
npm run build
MONGOZEL_PASSWORD=change-me node .output/server/index.mjs
```

## Development

```sh
npm install
npm run dev    # http://localhost:3000
npm run check  # typecheck + unit tests + schema-boundary guard
```
