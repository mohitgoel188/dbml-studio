/** Messages to the IDE. Mirrors `HostMessage` in the Kotlin preview package; keep them in step. */
export type HostMessage =
  | { type: "saveLayout"; layout: string }
  | { type: "export"; dataUrl: string }
  | { type: "setHeaderColour"; offset: number; colour: string }
  | { type: "setGroupColour"; offset: number; colour: string }
  | { type: "addStickyNote"; name: string; text: string }
  | { type: "deleteStickyNote"; offset: number }
  | { type: "setNoteAnchor"; offset: number; anchor?: string }
  | { type: "toggleFullscreen" };

declare global {
  interface Window {
    __host?: (message: HostMessage | { type: string }) => void;
  }
}

/** Posts to the IDE. A no-op outside the IDE (dev server, tests), where there is no host. */
export function postToHost(message: HostMessage): void {
  window.__host?.(message);
}
