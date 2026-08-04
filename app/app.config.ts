// The design raises floating surfaces above the page: menus, selects and
// tooltips share one treatment (ink-900 with a stronger border), declared
// once so a surface change is a single edit.
const floatingSurface = {
  slots: {
    content: "bg-ink-900 ring-ink-700",
  },
};

export default defineAppConfig({
  ui: {
    colors: {
      // Custom scales from the "Mongozel Dark" design, defined in
      // assets/css/main.css: cyan accent and blue-tinted gray ramp.
      primary: "accent",
      neutral: "ink",
    },

    // Modals sit one step higher, on `panel`, with a dimmed blurred backdrop.
    modal: {
      slots: {
        content: "bg-panel divide-ink-800 ring-ink-700",
        overlay: "bg-black/60 backdrop-blur-xs",
      },
    },
    dropdownMenu: floatingSurface,
    contextMenu: floatingSurface,
    select: floatingSurface,
    selectMenu: floatingSurface,
    popover: floatingSurface,
    tooltip: floatingSurface,
  },
});
