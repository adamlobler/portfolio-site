"use client";

/**
 * Which treatment the homepage hero runs, as a visitor-side preference.
 *
 * The same shape as the axis store in `lib/theme/store`, and for the same
 * reason: a cookie is the persistence, nothing server-side reads it, and so
 * every route stays statically generated. The hero canvas is client-only
 * anyway, so the choice is applied the moment it mounts — there is nothing
 * for the server to get wrong and no flash to avoid.
 *
 * `/lab` writes it, the homepage reads it, and `DEFAULT_TREATMENT_ID` is what
 * anyone who has never opened `/lab` gets. It imports `ids`, never the
 * registry: this module is in the homepage's first chunk and the treatments
 * must not be.
 */

import { useSyncExternalStore } from "react";

import { isTreatmentId, type TreatmentId } from "./ids";

export const HERO_COOKIE = "al-hero";
const MAX_AGE = 60 * 60 * 24 * 365;

/** Same event for every subscriber, since a cookie fires nothing by itself. */
const EVENT = "al-hero-change";

let snapshot: TreatmentId | null = null;

/**
 * `TreatmentId | null`, and the null is the point.
 *
 * The treatment a visitor gets when they have never picked one is now a
 * function of the theme (`THEME_TREATMENT`), not a constant, so this has to be
 * able to say "no opinion" rather than quietly answering with one. An invalid
 * value folds into the same answer: a cookie naming a deleted treatment should
 * fall through to the theme's pairing, not to a treatment nobody chose either.
 */
function read(): TreatmentId | null {
  const match = new RegExp(`(?:^|; )${HERO_COOKIE}=([^;]*)`).exec(
    document.cookie
  );
  const id = match ? decodeURIComponent(match[1]) : null;
  return isTreatmentId(id) ? id : null;
}

function subscribe(listener: () => void): () => void {
  const onChange = () => {
    snapshot = read();
    listener();
  };
  onChange();
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

export function setTreatmentChoice(id: string): void {
  if (!isTreatmentId(id)) return;
  document.cookie = `${HERO_COOKIE}=${id}; path=/; max-age=${MAX_AGE}; samesite=lax`;
  window.dispatchEvent(new Event(EVENT));
}

export function useTreatmentChoice(): TreatmentId | null {
  // The server snapshot is `null` because the server cannot read the cookie —
  // deliberately, so every route stays static.
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => null
  );
}
