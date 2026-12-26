export type VendorRow = { name: string; phone: string; category: string };

/** Same rule as the server: ten digits for India, or a + and the country code. */
export function isVendorPhone(value: string): boolean {
  const raw = value.trim();
  const digits = raw.replace(/\D/g, "");
  if (raw.startsWith("+")) return digits.startsWith("91") ? /^91[6-9]\d{9}$/.test(digits) : digits.length >= 10 && digits.length <= 15;
  return /^(0|91)?[6-9]\d{9}$/.test(digits);
}

/** Reads rows pasted from a spreadsheet or typed with commas. The phone number can be in any column. */
export function parseVendorList(text: string): VendorRow[] {
  const rows = text.split(/\r?\n/).filter((line) => line.trim()).map((line) => {
    const cells = line.split(line.includes("\t") ? "\t" : /[,;]/).map((cell) => cell.trim().replace(/^"|"$/g, ""));
    const phoneAt = cells.findIndex((cell) => /^[+\d][\d\s()-]{2,}$/.test(cell));
    const [name = "", category = ""] = cells.filter((cell, index) => index !== phoneAt && cell);
    return { name, phone: cells[phoneAt] ?? "", category };
  });
  const isHeading = rows[0] && !rows[0].phone && /name|phone|mobile|category/i.test(text.split(/\r?\n/).find((line) => line.trim()) ?? "");
  return isHeading ? rows.slice(1) : rows;
}
