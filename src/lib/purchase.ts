// How a product can be bought online. ikas charges its own price, so the storefront only sends
// a customer there when ikas holds exactly the price the storefront shows.

type PurchaseFields = {
  onlineSale: number;
  stock: number;
  priceKurus: number | null;
  ikasPriceKurus: number | null;
  ikasListed: number | null;
  ikasError: string | null;
};

export type PurchaseState =
  | "off" // not sold online; WhatsApp only
  | "sold-out"
  | "waiting" // ikas does not hold the current price yet
  | "ready";

export function purchaseState(product: PurchaseFields): PurchaseState {
  if (!product.onlineSale || product.priceKurus === null) return "off";
  if (product.stock <= 0) return "sold-out";
  if (!product.ikasListed || product.ikasError !== null || product.ikasPriceKurus !== product.priceKurus) return "waiting";
  return "ready";
}

export const purchaseLabels: Record<PurchaseState, string> = {
  off: "Çevrimiçi satışta değil",
  "sold-out": "Tükendi",
  waiting: "ikas’a gönderilmeyi bekliyor",
  ready: "Satışa hazır",
};

/** Sold-out products stay on the storefront as "Stokta yok", without a buy button. */
export function isSoldOut(product: PurchaseFields) {
  return purchaseState(product) === "sold-out";
}

/** The panel accepts 0–999 pieces per product. */
export const stockLimit = 999;

/** At or below this many pieces the storefront says "Son N parça" and the panel warns. */
export const lowStockLimit = 3;

/** Online, still in stock, but at or below the warning limit. */
export function isLowStock(product: PurchaseFields) {
  const state = purchaseState(product);
  return (state === "ready" || state === "waiting") && product.stock <= lowStockLimit;
}

export const restockNote = "En kısa zamanda yenisi gelecektir. Detaylı bilgi için mağazamızla iletişime geçin.";
