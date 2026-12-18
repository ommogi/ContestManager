const eur = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

export const money = (cents: number | null | undefined) => eur.format((cents ?? 0) / 100);

/**
 * "40,50" o "40.50" → 4050 céntimos. Null si está vacío o no es un importe: nada de signos, separadores de
 * miles ni notación científica («1e3» no son 1000 €), que es más fácil que sean una errata.
 */
export function parseMoney(input: FormDataEntryValue | string | null | undefined): number | null {
  if (input == null || input === "") return null;
  const text = String(input).replace(/\s|€/g, "");
  if (!/^\d{1,7}([.,]\d{1,2})?$/.test(text)) return null;
  return Math.round(Number(text.replace(",", ".")) * 100);
}

/** Como `parseMoney`, para campos opcionales: vacío = 0 y null solo si lo escrito no vale. */
export const parseOptionalMoney = (input: FormDataEntryValue | null | undefined) =>
  input == null || String(input).trim() === "" ? 0 : parseMoney(input);

export const centsToInput = (cents: number | null | undefined) => ((cents ?? 0) / 100).toFixed(2).replace(".", ",");
