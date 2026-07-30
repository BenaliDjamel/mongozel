/**
 * Instance-wide gate: when MONGOZEL_PASSWORD is set, every request needs a
 * session except the login flow itself and framework assets. Without it the
 * server is an open proxy to any MongoDB it can reach — fine on localhost,
 * not on a network.
 */
export default defineEventHandler(async (event) => {
  const instancePassword = configuredPassword();
  const pathname = event.path.split("?")[0] ?? event.path;

  if (!instancePassword) {
    if (pathname === "/login") return sendRedirect(event, "/", 302);

    return;
  }

  if (isPublicServerPath(pathname)) {
    // An already-authenticated visit to /login lands back on the app.
    if (pathname === "/login") {
      const session = await useAuthSession(event);

      if (session.data.authenticated === true) return sendRedirect(event, "/", 302);
    }

    return;
  }

  const session = await useAuthSession(event);

  if (session.data.authenticated === true) return;

  if (pathname.startsWith("/api/")) {
    throw createError({ statusCode: 401, message: "Authentication required." });
  }

  return sendRedirect(event, "/login", 302);
});
