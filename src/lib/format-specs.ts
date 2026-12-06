const gramFormat = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 3 });
export const karats: Readonly<Record<number, number>> = {
  333: 8, 375: 9, 416: 10, 417: 10, 585: 14, 750: 18, 875: 21, 916: 22, 917: 22, 995: 24, 999: 24, 1000: 24,
};

export function formatSpecs({ weightMilligrams, purityMillesimal }: {
  weightMilligrams: number | null;
  purityMillesimal: number | null;
}) {
  const purity = purityMillesimal === null ? ""
    : karats[purityMillesimal] ? `${karats[purityMillesimal]} ayar` : `${purityMillesimal} milyem`;
  const weight = weightMilligrams === null ? "" : `${gramFormat.format(weightMilligrams / 1000)} g`;
  return [purity, weight].filter(Boolean).join(" · ");
}
