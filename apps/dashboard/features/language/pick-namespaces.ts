type Messages = Record<string, unknown>;

/**
 * Only the named top-level namespaces of a catalogue, for `ClientMessages`. A name the catalogue doesn't have
 * (a typo, or a namespace not added yet) throws outside production, so its keys never show raw on a page
 * unnoticed; in production it is left out.
 */
export function pickNamespaces(messages: Messages, namespaces: string[]): Messages {
  const unknown = namespaces.filter((n) => !(n in messages));
  if (unknown.length > 0 && process.env.NODE_ENV !== "production") {
    throw new Error(`ClientMessages: no messages namespace ${unknown.map((n) => `"${n}"`).join(", ")}.`);
  }
  return Object.fromEntries(namespaces.filter((n) => n in messages).map((n) => [n, messages[n]]));
}
