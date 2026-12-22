/** One date style everywhere, whatever language the browser is set to. */
export function formatDate(value?: string | null, withTime = false) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.valueOf())) return "";
  return date.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}) });
}

/** estimatedDelivery is sometimes a date and sometimes words such as "3-5 days". */
export function formatDelivery(value?: string | null) {
  return value && /^\d{4}-\d{2}-\d{2}/.test(value) ? formatDate(value) : value || "To be confirmed";
}

/** Order ids are long; people only need enough of one to tell orders apart. */
export function shortOrderId(id: string) {
  const code = id.replace(/^order[-_]?/i, "");
  return `#${code.slice(0, 8).toUpperCase()}`;
}
