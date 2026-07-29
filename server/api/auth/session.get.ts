import type { AuthSessionInfo } from "#shared/api/types";

export default defineEventHandler(async (event): Promise<AuthSessionInfo> => {
  const instancePassword = configuredPassword();

  if (!instancePassword) return { authRequired: false, authenticated: true };

  const session = await useAuthSession(event);

  return {
    authRequired: true,
    authenticated: session.data.authenticated === true,
  };
});
