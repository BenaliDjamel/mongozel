<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string;
    description?: string;
    icon?: string;
    /** Pick the level that fits the surrounding heading hierarchy. */
    headingLevel?: "h2" | "h3";
  }>(),
  { description: undefined, icon: undefined, headingLevel: "h2" },
);
</script>

<template>
  <div class="text-center">
    <div v-if="icon"
      class="mx-auto flex size-12 items-center justify-center rounded-xl bg-elevated ring ring-default">
      <UIcon :name="icon" class="size-6 text-dimmed" aria-hidden="true" />
    </div>

    <component :is="headingLevel" :class="['font-semibold text-highlighted', icon && 'mt-4']">
      {{ title }}
    </component>

    <p v-if="description" class="mx-auto mt-1 max-w-sm text-sm text-muted">
      {{ description }}
    </p>

    <!-- Call-to-action area, e.g. an "Insert document" button. -->
    <div v-if="$slots.default" class="mt-4 flex justify-center">
      <slot />
    </div>
  </div>
</template>
