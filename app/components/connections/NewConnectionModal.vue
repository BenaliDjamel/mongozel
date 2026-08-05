<script setup lang="ts">
// Adds a cluster without leaving the workspace: same connection string the
// home page takes, opened as soon as it is saved.
const open = defineModel<boolean>("open", { required: true });

const { uri, uriError, testing, testOutcome, testConnection, saveAndOpen, reset } =
  useConnectionLauncher();

const uriInput = useTemplateRef("uriInput");

/** Lets the footer button submit the form it sits outside of. */
const formId = useId();

watch(open, async (isOpen) => {
  if (!isOpen) return;

  reset();

  await nextTick();
  uriInput.value?.inputRef?.focus();
});

async function submit() {
  const opened = await saveAndOpen();

  // A rejected string keeps the dialog open with its error on the field.
  if (opened) open.value = false;
}

function close() {
  open.value = false;
}
</script>

<template>
  <UModal v-model:open="open" title="New connection"
    description="Paste a MongoDB connection string. It is saved on this device only.">
    <template #body>
      <form :id="formId" @submit.prevent="submit">
        <UFormField :error="uriError" label="Connection string">
          <UInput ref="uriInput" v-model="uri" placeholder="mongodb+srv://user:pass@cluster0.example.net"
            aria-label="Connection string" :ui="{ base: 'font-mono' }" class="mt-1 w-full" />
        </UFormField>

        <ConnectionTestResult :testing="testing" :outcome="testOutcome" class="mt-2.5" />
      </form>
    </template>

    <template #footer>
      <div class="flex w-full items-center gap-2">
        <UButton color="neutral" variant="ghost" icon="i-lucide-plug" label="Test" :disabled="testing"
          title="Check the cluster without saving this connection" @click="testConnection" />

        <span class="flex-1" />

        <UButton color="neutral" variant="subtle" label="Cancel" @click="close" />
        <UButton type="submit" :form="formId" label="Connect" :disabled="testing" />
      </div>
    </template>
  </UModal>
</template>
