import { navState } from "../signals";
import type { DocumentType } from "../types";

/** The document currently being viewed, or null when nothing is selected. */
export function currentDoc(): DocumentType | null {
  return navState.value?.currentDoc || null;
}
