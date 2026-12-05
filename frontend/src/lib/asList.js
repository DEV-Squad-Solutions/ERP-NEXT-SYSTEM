/** Tolerates any list shape the API hands back: an array, { items: [] }, or nothing. */
export const asList = (value) => {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.items)) return value.items;
  if (Array.isArray(value?.data)) return value.data;
  return [];
};
