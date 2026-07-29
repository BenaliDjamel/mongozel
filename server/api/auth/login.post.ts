import { loginRequestSchema } from "#shared/api/schemas/auth";
import type { LoginResult } from "#shared/api/types";

const FAILED_ATTEMPT_DELAY_MS = 500;

export default defineEventHandler(async (event): Promise<LoginResult> => {
  const instancePassword = configuredPassword();

  if (!instancePassword) {
    throw createError({
      statusCode: 404,
      message: "Password authentication is not enabled on this instance.",
    });
  }

  const body = await readValidatedBody(event, (raw) => {
    const result = loginRequestSchema.safeParse(raw ?? {});

    if (!result.success) {
      throw createError({
        statusCode: 400,
        message: result.error.issues[0]?.message ?? "Invalid request body.",
      });
    }

    return result.data;
  });

  if (!passwordMatches(body.password, instancePassword)) {
    // A flat delay keeps unattended guessing slow without per-client state.
    await new Promise((resolve) => setTimeout(resolve, FAILED_ATTEMPT_DELAY_MS));

    throw createError({ statusCode: 401, message: "Incorrect password." });
  }

  const session = await useAuthSession(event);
  await session.update({ authenticated: true });

  return { authenticated: true };
});
