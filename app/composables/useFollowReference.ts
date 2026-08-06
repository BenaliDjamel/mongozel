import type { InjectionKey, Ref } from "vue";

/** A multi-match lookup awaiting the user's pick of a collection. */
export interface FollowReferenceChoice {
  objectId: string;
  collections: string[];
}

export interface FollowReferenceController {
  /** Hex of the id whose lookup is in flight; undefined while idle. */
  pendingObjectId: Readonly<Ref<string | undefined>>;
  /** Locate the id in the current database and jump to the collection
   * holding it — or open the picker when several collections match. */
  follow: (objectId: string) => void;
  /** The pending multi-match choice; the picker shows while it is set. */
  choice: Ref<FollowReferenceChoice | undefined>;
  /** Open one collection filtered to the id, query already run. */
  jumpTo: (objectId: string, collection: string) => void;
}

const followReferenceKey: InjectionKey<FollowReferenceController> =
  Symbol("follow-reference");

/**
 * One follow-reference owner per document panel: the panel provides the
 * lookup, the picker and the navigation once, and every ObjectId leaf in
 * its tree renders only a plain button that calls `follow`. A tree without
 * a provider (a context this feature does not fit) shows no affordance.
 */
export function provideFollowReference(): FollowReferenceController {
  const { connectionId, db } = useCollectionContext();
  const documentsApi = useDocumentsApi();
  const { send: sendQueryHandoff } = useQueryHandoff();
  const { openCollection } = useCollectionNavigation();
  const toast = useToast();

  const pendingObjectId = ref<string>();
  const choice = ref<FollowReferenceChoice>();

  const { run: locate } = useApiMutation(
    (objectId: string) => documentsApi.locateObjectId(objectId),
    {
      toastErrorTitle: "Could not follow the reference",
      onSuccess: ({ collections }, objectId) => {
        pendingObjectId.value = undefined;

        if (collections.length === 0) {
          toast.add({
            title: "No referenced document",
            description: `No collection in ${db.value} has a document with _id ${objectId}.`,
            icon: "i-lucide-unlink",
            color: "neutral",
          });

          return;
        }

        if (collections.length === 1) {
          jumpTo(objectId, collections[0]!);

          return;
        }

        choice.value = { objectId, collections };
      },
      onError: () => {
        pendingObjectId.value = undefined;
      },
    },
  );

  function follow(objectId: string) {
    if (pendingObjectId.value) return;

    pendingObjectId.value = objectId;
    locate(objectId);
  }

  function jumpTo(objectId: string, collection: string) {
    choice.value = undefined;

    sendQueryHandoff(connectionId.value, {
      kind: "find",
      db: db.value,
      collection,
      // Through the shell renderer, so the filter text matches what the
      // query bar's parser and the saved-query previews produce.
      text: `{ _id: ${valueToShellText({ $oid: objectId })} }`,
    });

    openCollection(db.value, collection);
  }

  const controller: FollowReferenceController = {
    pendingObjectId,
    follow,
    choice,
    jumpTo,
  };

  provide(followReferenceKey, controller);

  return controller;
}

/** Undefined where no ancestor panel offers the capability. */
export function useFollowReference(): FollowReferenceController | undefined {
  return inject(followReferenceKey, undefined);
}
