<script setup lang="ts">
// The Mongozel leaf mark, from the "Mongozel Dark" design. The leaf takes
// currentColor, so the surrounding chip sets it: text-inverted on solid
// accent chips, text-primary on tinted ones. The vein is drawn in the accent
// color — on a solid accent chip that equals the chip background, which is
// what cuts the leaf in two.
withDefaults(
  defineProps<{
    /** Center vein; the design omits it on small tinted chips. */
    vein?: boolean;
  }>(),
  { vein: true },
);
</script>

<template>
  <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <g transform="rotate(22 16 16)">
      <path d="M16 3C23 9 25 19 16 29C7 19 9 9 16 3Z" fill="currentColor" />
      <path v-if="vein" d="M16 8C15.6 13 15.6 19 16 24" class="stroke-primary" stroke-width="1.6"
        stroke-linecap="round" />
    </g>
  </svg>
</template>
