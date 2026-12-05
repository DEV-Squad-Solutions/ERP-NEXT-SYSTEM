/**
 * Which fields are currently rendered with their own inline error slot.
 *
 * A validation message that a form already shows under its field does not need
 * a toast on top of it: on a phone the toast covers a large part of the screen
 * and repeats text the user can already see. Forms register their inline fields
 * while they are open; the global API error toast asks this module whether the
 * error is already on screen somewhere.
 */

import { toFieldName } from "./serverFormErrors.js";

const inline = new Map();

/** @returns {() => void} unregister */
export function registerInlineFields(owner, names) {
  const key = String(owner);
  inline.set(key, names.map(toFieldName).filter(Boolean));

  return () => {
    inline.delete(key);
  };
}

export function inlineFieldNames() {
  const all = new Set();
  inline.forEach((names) => names.forEach((name) => all.add(name)));
  return [...all];
}

/**
 * True when every field the server complained about has an inline slot on
 * screen, so the message is already visible without a toast.
 */
export function isShownInline(error) {
  const errors = error?.data?.errors;

  if (!errors || typeof errors !== "object") return false;

  const keys = Object.keys(errors).map(toFieldName).filter(Boolean);

  if (keys.length === 0) return false;

  const registered = inlineFieldNames();

  return keys.every((key) => registered.includes(key));
}
