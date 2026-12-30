import { useCallback, useEffect, useRef, useState } from 'react';
import { openSearch } from '../../../lib/pagefind';

/** True when a keystroke belongs to whatever the reader is typing in. */
function inField(target: EventTarget | null): boolean {
  return !!closestElement(target, 'input, textarea, select, [contenteditable]');
}

/**
 * True while some other modal owns the keyboard. Only ever called while
 * closed: the palette renders nothing then, so any dialog found belongs to
 * someone else, and opening on top of it would strand the reader behind it.
 */
function otherModalOpen(): boolean {
  return document.querySelector('[role="dialog"][aria-modal="true"]') !== null;
}

/**
 * The nearest matching element, or null. Guards the instance check because
 * `focusin` and `pointerenter` also fire with `document` as the target, which
 * has no `closest`.
 */
function closestElement(target: EventTarget | null, selector: string): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>(selector) : null;
}

/** The first trigger a reader can actually see: the tab cell, or the chrome button on a phone. */
function visibleTrigger(): HTMLElement | null {
  return (
    [...document.querySelectorAll<HTMLElement>('[data-palette-open]')].find(
      (el) => el.offsetParent !== null
    ) ?? null
  );
}

/** Where Esc should send focus when the palette was opened by a shortcut. */
function restoreTarget(): HTMLElement | null {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body) return active;
  return visibleTrigger();
}

/** Whether the palette is open, from its shortcuts and the triggers in the chrome. */
export function usePaletteOpen(): { open: boolean; close: () => void } {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLElement | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  // Opening is always an explicit action: a shortcut, or a click on one of
  // the chrome triggers. The trigger is remembered so Esc can hand focus back.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const shortcut = event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey);
      if (shortcut) {
        // ⌘K is the browser's own bookmark search on some platforms.
        event.preventDefault();
        // Never open on top of another modal. The invaders overlay owns the
        // keyboard while it is up, and a palette opening behind it strands the
        // reader in a dialog they cannot see.
        if (!open && otherModalOpen()) return;
        if (!open) triggerRef.current = restoreTarget();
        setOpen((was) => !was);
        return;
      }
      if (
        !open &&
        event.key === '/' &&
        !inField(event.target) &&
        !event.metaKey &&
        !event.ctrlKey &&
        !otherModalOpen()
      ) {
        event.preventDefault();
        triggerRef.current = restoreTarget();
        setOpen(true);
      }
    }

    function onClick(event: MouseEvent) {
      const trigger = closestElement(event.target, '[data-palette-open]');
      if (!trigger) return;
      triggerRef.current = trigger;
      setOpen((was) => !was);
    }

    function prefetch(event: Event) {
      if (closestElement(event.target, '[data-palette-open]')) {
        openSearch().catch(() => undefined);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onClick);
    document.addEventListener('pointerenter', prefetch, true);
    document.addEventListener('focusin', prefetch);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('click', onClick);
      document.removeEventListener('pointerenter', prefetch, true);
      document.removeEventListener('focusin', prefetch);
    };
  }, [open]);

  // The chrome triggers are server-rendered, so their open state is set here.
  useEffect(() => {
    for (const trigger of document.querySelectorAll('[data-palette-open]')) {
      trigger.setAttribute('aria-expanded', String(open));
    }
  }, [open]);

  return { open, close };
}
