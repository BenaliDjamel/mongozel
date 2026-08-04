<script setup lang="ts">
import type { RadioGroupItem } from "@nuxt/ui";
import type { AppSettings } from "~/composables/useSettings";

// The gear button and its modal in one piece, so every page mounts
// settings the same way.
const { settings, update } = useSettings();

const { data: authSession } = useAuthSessionInfo();
const { logout } = useAuth();

const open = ref(false);

async function signOut() {
  await logout();

  await navigateTo("/login");
}

const readOnly = computed({
  get: () => settings.value.readOnly,
  set: (value: boolean) => update({ readOnly: value }),
});

const defaultSort = computed({
  get: () => settings.value.defaultSort,
  set: (value: AppSettings["defaultSort"]) => update({ defaultSort: value }),
});

const defaultSortItems: RadioGroupItem[] = [
  {
    label: "Mongozel server default",
    description: "No sort is sent; MongoDB decides the order.",
    value: "server",
  },
  {
    label: "_id: 1",
    description: "Oldest documents first.",
    value: "id-ascending",
  },
  {
    label: "_id: -1",
    description: "Newest documents first.",
    value: "id-descending",
  },
];
</script>

<template>
  <UModal v-model:open="open" title="Settings" description="Preferences apply everywhere and persist on this device.">
    <UButton icon="i-lucide-sliders-horizontal" size="xs" color="neutral" variant="ghost" aria-label="Settings"
      title="Settings" />

    <template #body>
      <div class="space-y-6">
        <USwitch v-model="readOnly" label="Read-only mode"
          description="Limit Mongozel strictly to read operations — inserting, editing, cloning and deleting are removed." />

        <UFormField label="Default sort for the query bar"
          description="Applied when a query runs without an explicit sort; the Sort option always wins.">
          <URadioGroup v-model="defaultSort" :items="defaultSortItems" class="mt-2" />
        </UFormField>

        <div v-if="authSession?.authRequired" class="border-t border-default pt-6">
          <UButton icon="i-lucide-log-out" label="Sign out" color="neutral" variant="subtle" @click="signOut" />
        </div>
      </div>
    </template>
  </UModal>
</template>
