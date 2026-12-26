import { useRef } from "react";

/** A menu item is gone once its menu closes; the button that opened the menu is not. */
const findOpener = () => {
  const { activeElement } = document;
  const menuButton = activeElement?.closest("[role=menu]")?.getAttribute("aria-labelledby");
  return menuButton ? document.getElementById(menuButton) : (activeElement as HTMLElement | null);
};

/**
 * Lets keyboard users go on where they were once a dialog closes. Radix does that only for a dialog
 * with its own trigger, and ours are opened from anywhere.
 */
export const useReturnFocus = () => {
  const opener = useRef<HTMLElement>(null);
  return {
    onOpenAutoFocus: () => {
      opener.current = findOpener();
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      // What opened it may be gone too, such as a row that was deleted.
      const target = opener.current?.isConnected ? opener.current : document.querySelector("h1");
      target?.focus();
    },
  };
};
