import type { LogoutResult } from "#shared/api/types";

export default defineEventHandler(async (event): Promise<LogoutResult> => {
  const session = await useAuthSession(event);
  await session.clear();

  return { loggedOut: true };
});
