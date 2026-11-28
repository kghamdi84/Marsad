import { useEffect, useRef } from 'react';

/** True when the key press belongs to a text field, so shortcuts never steal typing. */
function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
}

/**
 * The shell shortcuts of the handoff: `/` or Cmd+K (Ctrl+K) opens the palette, `g` then a letter jumps to a page
 * (within 1.5 s), `[` collapses or expands the menu. Esc is handled by each overlay.
 */
export function useShellShortcuts(handlers: {
  palette: () => void;
  go: (letter: string) => boolean;
  toggleMenu: () => void;
}) {
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  });
  useEffect(() => {
    let gAt = 0;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        ref.current.palette();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      // An open modal (palette, drawer, quick look sheet) keeps its own keys; hidden ones do not count.
      const modal = [...document.querySelectorAll<HTMLElement>('[aria-modal="true"]')].some(
        (el) => el.getClientRects().length > 0,
      );
      if (modal) return;
      if (e.key === '/') {
        e.preventDefault();
        ref.current.palette();
      } else if (e.key === '[') {
        ref.current.toggleMenu();
      } else if (e.key === 'g') {
        gAt = Date.now();
      } else if (gAt && Date.now() - gAt < 1500) {
        gAt = 0;
        if (ref.current.go(e.key.toLowerCase())) e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
