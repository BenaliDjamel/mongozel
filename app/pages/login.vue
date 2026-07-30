<script setup lang="ts">
import type { FetchErrorLike } from "~/utils/fetch-error";

useHead({
  title: "Sign in — Mongozel",
});

const { login } = useAuth();

const password = ref("");
const errorMessage = ref("");
const submitting = ref(false);

async function submit() {
  if (!password.value || submitting.value) return;

  submitting.value = true;
  errorMessage.value = "";

  try {
    await login(password.value);
    await navigateTo("/");
  } catch (error) {
    errorMessage.value = fetchErrorMessage(error as FetchErrorLike);
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <main class="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-6 pb-24">
    <header class="flex items-center gap-3">
      <div
        class="flex size-10 items-center justify-center rounded-xl bg-sky-300 font-mono text-lg font-bold text-slate-900">
        { }
      </div>
      <h1 class="text-2xl font-bold text-highlighted">mongozel</h1>
    </header>

    <p class="mt-6 text-sm text-muted">
      This instance is password-protected. Enter the instance password to
      continue.
    </p>

    <form class="mt-6 space-y-4" @submit.prevent="submit">
      <UFormField label="Password" :error="errorMessage">
        <UInput v-model="password" type="password" size="xl" autofocus autocomplete="current-password"
          aria-label="Instance password" class="w-full" />
      </UFormField>

      <UButton type="submit" size="xl" label="Sign in" :loading="submitting" block />
    </form>
  </main>
</template>
