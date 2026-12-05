/**
 * Server validation errors -> form fields.
 *
 * A message that is already shown under its own field does not need a toast on
 * top of it, especially on a phone where the toast covers a large part of the
 * screen and repeats text the user can see. Callers mark the fields first and
 * only toast when nothing was marked.
 */

/** The PascalCase keys ASP.NET returns -> the camelCase names the forms use. */
export const toFieldName = (key) => {
  const text = String(key || "");
  if (!text) return "";
  return text.charAt(0).toLowerCase() + text.slice(1);
};

/**
 * Copy `error.data.errors` onto the matching form fields.
 *
 * @param {any} error the rejected mutation payload
 * @param {(field: string, options: { type: string, message: string }) => void} setError react-hook-form's setError
 * @param {{ fields: string[] }} options the field names this form renders inline
 * @returns {boolean} true when at least one message was attached to a field
 */
export function applyServerFieldErrors(error, setError, { fields = [] } = {}) {
  const errors = error?.data?.errors;

  if (!errors || typeof errors !== "object" || fields.length === 0) return false;

  let marked = false;

  Object.entries(errors).forEach(([key, value]) => {
    const field = toFieldName(key);

    if (!fields.includes(field)) return;

    const message = Array.isArray(value) ? value[0] : value;

    if (!message) return;

    setError(field, { type: "server", message: String(message) });
    marked = true;
  });

  return marked;
}

/**
 * The one-line message to show when the error cannot be attached to a field.
 */
export function serverErrorMessage(error, fallback) {
  return (
    error?.data?.errors?.RowVersion?.[0] ||
    error?.data?.detail ||
    error?.data?.title ||
    fallback
  );
}
