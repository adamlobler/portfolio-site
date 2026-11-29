"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { XMarkIcon } from "@heroicons/react/24/outline";

import { useDialog } from "../../lib/a11y/dialog";

/**
 * A titled dialog over a scrim.
 *
 * The frame is the component and the content is yours: it owns the overlay,
 * the title, the way out, and everything `useDialog` brings with it — focus
 * containment, the scroll lock, Escape, and handing focus back when it goes.
 * Children are rendered into the body and nothing here looks at them.
 *
 * The title is not decoration. It is the dialog's accessible name, wired
 * through `aria-labelledby` to the one element that displays it, so the name a
 * screen reader announces cannot drift from the name on the screen. That is
 * why it is a required prop rather than a slot: a modal with no name is a
 * dialog that announces itself as "dialog".
 *
 * The close button is required for the same kind of reason. Below 48rem this
 * covers the whole screen, and a scrim you cannot see is not an affordance —
 * Escape is a keyboard away and clicking outside is a region that does not
 * exist. So there is always something to press.
 *
 * `components/theme/ThemePanel` is deliberately *not* built on this. It hangs
 * off the navbar trigger as a popover, has no title bar, and is dismissed by
 * clicking back out of it; it would have to give all three of those up to be
 * a modal, and they are what make it feel like part of the nav.
 */

type Props = {
  open: boolean;
  /** Called by Escape, the scrim, and the close button alike. */
  onClose: () => void;
  /** The dialog's name, shown in the title bar and announced as its label. */
  title: string;
  children: ReactNode;
  /** Pinned under the body, outside the scroll — actions, usually. */
  footer?: ReactNode;
  /** Short label for the close button, where "Close" is not specific enough. */
  closeLabel?: string;
};

export default function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  closeLabel = "Close",
}: Props) {
  const uid = useId();
  const titleId = `${uid}-title`;

  /**
   * Focus, handed back to whatever opened this.
   *
   * `useDialog` restores focus too, but only while it is still inside the
   * overlay it is closing — a good rule it cannot apply here, because the
   * portal unmounts in the same commit and focus has already fallen to
   * `<body>` by the time its cleanup looks. An effect on `open` runs *after*
   * that commit, which is the only moment both facts are true: the dialog is
   * gone, and nothing has claimed focus in its place.
   *
   * Guarded, so a close that deliberately sends focus somewhere — a dialog
   * that opens another one — is not dragged back here.
   */
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (open) {
      opener.current = document.activeElement as HTMLElement | null;
      return;
    }
    const back = opener.current;
    opener.current = null;
    const active = document.activeElement;
    if (back && (!active || active === document.body)) back.focus();
  }, [open]);

  /**
   * The scrim carries the ref, so clicking outside the card is a click on the
   * element that owns the handler — no document-level listener to install,
   * leak, or race with whatever opened this.
   */
  const { ref, onBackdropClick } = useDialog({ open, onClose });

  if (!open) return null;

  return createPortal(
    <div ref={ref} onClick={onBackdropClick} className="modal-scrim">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="modal"
      >
        <header className="modal__header">
          <h2 id={titleId} className="modal__title">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="modal__close"
            aria-label={closeLabel}
          >
            <XMarkIcon className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="modal__body">{children}</div>

        {footer ? <div className="modal__footer">{footer}</div> : null}
      </div>
    </div>,
    document.body
  );
}
