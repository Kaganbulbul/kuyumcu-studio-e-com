/** Default markup of the gram gold and coin groups over the base price, in basis points (300 = %3). */
export const defaultMarginBasisPoints = 300;
/** Crafted jewellery adds no markup: its profit comes from the additional millesimal. */
export const craftedMarginBasisPoints = 0;
/**
 * The published price is kept while it stays within this many millesimal of the target,
 * so a 585 + 300 product never shows less than 585 + 297 at the current quote.
 */
export const toleranceMillesimal = 3;
/** Highest markup the panel accepts (2.000 = %20). */
export const marginLimitBasisPoints = 2000;
/** Product groups whose markup the shop sets in the panel. Other groups add no markup. */
export const customMarginCategories: readonly string[] = ["Gram altın", "Sarrafiye grubu"];

/** How a product's profit is set: the shop-wide percentage, or millesimal added per product. */
export type ProfitMode = "percent" | "millesimal";
export const profitModes: readonly ProfitMode[] = ["percent", "millesimal"];

/** New and older products start with the percentage in the gram gold and coin groups, millesimal elsewhere. */
export function defaultProfitMode(category: string): ProfitMode {
  return customMarginCategories.includes(category) ? "percent" : "millesimal";
}

/** A percentage product uses its own rate, or the shop-wide rate when it has none. */
export function marginFor(mode: ProfitMode, customMarginBasisPoints: number, ownMarginBasisPoints: number | null = null) {
  return mode === "percent" ? ownMarginBasisPoints ?? customMarginBasisPoints : craftedMarginBasisPoints;
}

/** Reads "3", "2,5" or "%3" as basis points; undefined when it is not a rate the panel accepts. */
export function parseMarginPercent(input: string) {
  const value = input.replace("%", "").replace(",", ".").trim();
  if (!/^\d{1,2}(?:\.\d{1,2})?$/.test(value)) return undefined;
  const [whole, decimals = ""] = value.split(".");
  const basisPoints = Number(whole) * 100 + Number(decimals.padEnd(2, "0"));
  return basisPoints <= marginLimitBasisPoints ? basisPoints : undefined;
}

export interface PriceInputs {
  weightMilligrams: number;
  purityMillesimal: number;
  additionalMillesimal: number;
  quoteKurusPerGram: number;
  /** Markup over the base price, in basis points. Defaults to none. */
  marginBasisPoints?: number;
  publishedPriceKurus?: number;
  /** Return to the target price even when the published price is inside the band. */
  recenter?: boolean;
}

export function evaluatePrice({
  weightMilligrams,
  purityMillesimal,
  additionalMillesimal,
  quoteKurusPerGram,
  marginBasisPoints = craftedMarginBasisPoints,
  publishedPriceKurus,
  recenter = false,
}: PriceInputs) {
  const positiveInputs = [weightMilligrams, purityMillesimal, quoteKurusPerGram];
  if (
    positiveInputs.some((value) => !Number.isSafeInteger(value) || value <= 0) ||
    purityMillesimal > 1000 ||
    !Number.isSafeInteger(additionalMillesimal) ||
    additionalMillesimal < 0 ||
    !Number.isSafeInteger(marginBasisPoints) ||
    marginBasisPoints < 0 ||
    marginBasisPoints > marginLimitBasisPoints ||
    (publishedPriceKurus !== undefined &&
      (!Number.isSafeInteger(publishedPriceKurus) || publishedPriceKurus <= 0))
  ) {
    throw new RangeError("Fiyat hesabı girdileri geçersiz.");
  }

  const baseNumerator =
    BigInt(weightMilligrams) *
    (BigInt(purityMillesimal) + BigInt(additionalMillesimal)) *
    BigInt(quoteKurusPerGram);
  // Convert milligrams to grams, millesimal to a coefficient, and basis points to a ratio.
  const denominator = BigInt(1000) * BigInt(1000) * BigInt(10000);
  const target = BigInt(10000 + marginBasisPoints);
  const targetPriceKurus = Number(
    (baseNumerator * target + denominator / BigInt(2)) / denominator,
  );
  if (!Number.isSafeInteger(targetPriceKurus) || targetPriceKurus <= 0) {
    throw new RangeError("Hedef fiyat desteklenen aralığın dışında.");
  }

  if (publishedPriceKurus === undefined) {
    return { action: "initialize", priceKurus: targetPriceKurus } as const;
  }

  const comparablePrice = BigInt(publishedPriceKurus) * denominator;
  // The tolerance in the same units as baseNumerator * target: grams x millesimal x quote x ratio.
  const tolerance = BigInt(weightMilligrams) * BigInt(toleranceMillesimal) * BigInt(quoteKurusPerGram) * BigInt(10000);
  if (comparablePrice < baseNumerator * target - tolerance) {
    return { action: "increase", priceKurus: targetPriceKurus } as const;
  }
  if (comparablePrice > baseNumerator * target + tolerance) {
    return { action: "decrease", priceKurus: targetPriceKurus } as const;
  }
  if (recenter && publishedPriceKurus !== targetPriceKurus) {
    return { action: "refresh", priceKurus: targetPriceKurus } as const;
  }
  return { action: "keep", priceKurus: publishedPriceKurus } as const;
}

/**
 * The markup the published price carries right now, in millesimal over the gold content:
 * price = grams × (purity + markup) / 1000 × quote, so markup = price / (grams × quote) × 1000 − purity.
 */
export function liveMarkupMillesimal(priceKurus: number, weightMilligrams: number, purityMillesimal: number, quoteKurusPerGram: number) {
  return (priceKurus * 1_000_000) / (weightMilligrams * quoteKurusPerGram) - purityMillesimal;
}

/** The markup the price aims for, in the same millesimal: the additional millesimal plus any group margin. */
export function targetMarkupMillesimal(purityMillesimal: number, additionalMillesimal: number, marginBasisPoints: number) {
  return (purityMillesimal + additionalMillesimal) * (1 + marginBasisPoints / 10000) - purityMillesimal;
}
