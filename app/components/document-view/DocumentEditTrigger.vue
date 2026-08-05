<script setup lang="ts">
// Click-to-edit trigger of the field tree: a name or value renders as this
// button wherever a click should open its inline editor, so the affordance is
// styled once. Title, extra classes and the click handler fall through as
// attrs; the exposed focus() lets the tree hand focus back when an editor
// closes, exactly as it would to a plain button.
const button = useTemplateRef<HTMLButtonElement>("button");

defineExpose({
  focus: () => button.value?.focus(),
});
</script>

<template>
  <button ref="button" type="button"
    class="-mx-0.5 rounded-sm px-0.5 hover:bg-elevated hover:ring-1 hover:ring-accented">
    <slot />
  </button>
</template>
