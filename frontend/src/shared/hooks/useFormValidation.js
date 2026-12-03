import { useCallback, useMemo, useState } from "react";

// Live validation for controlled forms (the ones that keep their values in useState).
// validate(values, ctx) must be a pure function that returns { field: message } (null/empty = ok).
// - errors: every current error (use `isValid` to disable the submit button)
// - shown: errors for fields the user touched (blur) or already typed in, or all of them after a submit attempt
// - touch(name) on blur, touchAll() when a submit is attempted, resetTouched() when the form is reopened
export function useFormValidation(values, validate, ctx) {
  const [touched, setTouched] = useState({});
  const [attempted, setAttempted] = useState(false);

  const errors = useMemo(() => {
    const raw = validate(values, ctx) || {};
    return Object.fromEntries(Object.entries(raw).filter(([, msg]) => Boolean(msg)));
  }, [values, validate, ctx]);

  const shown = useMemo(() => {
    if (attempted) return errors;
    return Object.fromEntries(
      Object.entries(errors).filter(([name]) => {
        const v = values?.[name];
        return touched[name] || (v !== undefined && v !== null && String(v).trim() !== "");
      }),
    );
  }, [errors, touched, attempted, values]);

  const touch = useCallback((name) => setTouched((p) => (p[name] ? p : { ...p, [name]: true })), []);
  const touchAll = useCallback(() => setAttempted(true), []);
  const resetTouched = useCallback(() => {
    setTouched({});
    setAttempted(false);
  }, []);

  return { errors, shown, isValid: Object.keys(errors).length === 0, touch, touchAll, resetTouched };
}
