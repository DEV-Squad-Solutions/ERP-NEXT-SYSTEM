/** The failed backup to show in the banner: the newest one, unless a later success already happened. */
export function failureToShow(items, lastSuccessUtc) {
  const f = (items ?? []).find((r) => r.overallStatus === "Failed");
  if (!f) return null;
  if (lastSuccessUtc && new Date(lastSuccessUtc) > new Date(f.createdAtUtc)) return null;
  return f;
}

/** Toast description for a backup result: the Arabic hint first, else the raw reason. */
export function toastDetail(r) {
  return r?.failureHint || r?.errorDetails || null;
}
