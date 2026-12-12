"use client";

import { useRef, type KeyboardEvent } from "react";

/**
 * Roving focus for a one-dimensional group of controls.
 *
 * Tabs and radio groups are the same keyboard contract wearing two names:
 * exactly one member of the set is tabbable, the arrows move between them
 * wrapping at both ends, Home and End jump to the ends, and selection follows
 * focus. WAI-ARIA specifies it twice because the roles differ; the behaviour
 * does not, and this was copied between the two files before it was shared.
 *
 * It owns the element refs because moving the selection is only half the job —
 * the roving `tabIndex` moves with it, so focus has to be pushed to the new
 * element by hand or it lands back at the top of the document on the next Tab.
 */
export function useRoving<T extends HTMLElement>(
  ids: readonly string[],
  value: string,
  onValueChange: (id: string) => void,
  /**
   * Which arrows move the selection. The axis the group is *not* laid out on
   * is left alone deliberately: taking Up and Down on a horizontal strip would
   * mean calling `preventDefault` on the keys the page scrolls with, every
   * time focus happened to be on a tab.
   */
  orientation: "horizontal" | "vertical" = "horizontal"
) {
  const [prev, next_] =
    orientation === "vertical"
      ? (["ArrowUp", "ArrowDown"] as const)
      : (["ArrowLeft", "ArrowRight"] as const);

  const refs = useRef(new Map<string, T>());

  /** `ref` for member `id`, registering and releasing it as React mounts it. */
  const register = (id: string) => (node: T | null) => {
    if (node) refs.current.set(id, node);
    else refs.current.delete(id);
  };

  function onKeyDown(event: KeyboardEvent) {
    const index = ids.indexOf(value);
    if (index < 0) return;

    let next: number | null = null;
    if (event.key === next_) next = (index + 1) % ids.length;
    else if (event.key === prev) next = (index - 1 + ids.length) % ids.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = ids.length - 1;
    if (next === null) return;

    event.preventDefault();
    const id = ids[next];
    onValueChange(id);
    refs.current.get(id)?.focus();
  }

  return { refs, register, onKeyDown };
}
