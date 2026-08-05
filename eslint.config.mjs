// Flat config on top of the Nuxt-generated project config (@nuxt/eslint).
// Stylistic rules stay off: formatting is a deliberate hand style here
// (see CLAUDE.md); the linter enforces correctness, not layout.
import withNuxt from "./.nuxt/eslint.config.mjs";

export default withNuxt({
  rules: {
    // Layout, not correctness: the project's hand style keeps attributes
    // flowing on the first line (see CLAUDE.md's formatting stance).
    "vue/first-attribute-linebreak": "off",

    // The ariaLabel prop deliberately mirrors the ARIA attribute it forwards
    // to the editors' inner textarea; the kebab-case form would be typed as
    // the native aria-label attribute and fail the required-prop check.
    "vue/attribute-hyphenation": ["warn", "always", { ignore: ["ariaLabel"] }],

    // Props are typed, so `description?: string` already states that absence
    // is legal and the templates handle it. A `= undefined` default would
    // only restate the type.
    "vue/require-default-prop": "off",
  },
});
