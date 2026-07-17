import type { InjectionKey, Ref } from "vue";

type TreeExpansionAction = "expand" | "collapse";

interface TreeExpansionCommand {
  action: TreeExpansionAction;
  /** Increments per press, so repeating an action still notifies watchers. */
  serial: number;
}

/** Symbol key keeps the channel private to this provide/use pair. */
const COMMAND_KEY: InjectionKey<Ref<TreeExpansionCommand | undefined>> = Symbol(
  "document-tree-expansion",
);

/**
 * Broadcast expand-all / collapse-all over the document trees below the
 * provider. Nodes apply each command but keep owning their state, so
 * individual toggles still work between commands. The current command also
 * decides the initial state of nodes mounted later — children of a collapsed
 * node do not exist until it opens, and would otherwise miss the broadcast.
 */
export function provideDocumentTreeExpansion() {
  const command = ref<TreeExpansionCommand>();

  function send(action: TreeExpansionAction) {
    command.value = { action, serial: (command.value?.serial ?? 0) + 1 };
  }

  provide(COMMAND_KEY, command);

  return {
    expandAll: () => send("expand"),
    collapseAll: () => send("collapse"),
    /** Back to per-node defaults, e.g. when another page of documents loads. */
    reset: () => {
      command.value = undefined;
    },
  };
}

/**
 * Expansion state for one tree node: starts from `defaultExpanded` (or the
 * expand-all regime already in effect), follows later commands, and stays a
 * plain writable ref for the node's own toggle. "Collapse all" returns the
 * node to its default, which keeps a JSON document's root line open.
 */
export function useDocumentTreeExpansion(
  defaultExpanded: () => boolean = () => false,
): Ref<boolean> {
  const command = inject(COMMAND_KEY, undefined);

  const expanded = ref(
    command?.value?.action === "expand" ? true : defaultExpanded(),
  );

  if (command) {
    watch(command, (current) => {
      if (!current) return;

      expanded.value = current.action === "expand" ? true : defaultExpanded();
    });
  }

  return expanded;
}
