// Quantity-break and customer-group pricing: the same code as the website's (erp_frontend src/lib/pricing.ts).
// Keep the rule in step with erp_backend/supply_chain/pricing_schema.py.
export interface PriceGroup { id: string; name: string; discountPercent: number; isActive: boolean; customerCount?: number }
export interface PriceTier { productId: string; priceGroupId: string | null; minQuantity: number; price: number }
export interface PriceBook { groups: PriceGroup[]; tiers: PriceTier[]; customerGroups: Record<string, string> }

export const EMPTY_PRICE_BOOK: PriceBook = { groups: [], tiers: [], customerGroups: {} };

const round4 = (n: number) => Math.round(n * 10000) / 10000;

export function unitPriceFor(
  book: PriceBook, productId: string, standardPrice: number, quantity: number, groupId?: string | null,
): number {
  const mine = book.tiers.filter(t => t.productId === productId);
  const best = (rows: PriceTier[]) => {
    const ok = rows.filter(t => t.minQuantity <= quantity);
    return ok.length ? ok.reduce((a, b) => (b.minQuantity > a.minQuantity ? b : a)) : undefined;
  };
  const hit = (groupId ? best(mine.filter(t => t.priceGroupId === groupId)) : undefined)
    ?? best(mine.filter(t => !t.priceGroupId));
  if (hit) return hit.price;
  const group = groupId ? book.groups.find(g => g.id === groupId) : undefined;
  return group?.discountPercent ? round4(standardPrice * (100 - group.discountPercent) / 100) : standardPrice;
}

/** The tiers a customer in `groupId` could reach for this product, lowest quantity first (for "buy 10 for K45" hints). */
export function tiersFor(book: PriceBook, productId: string, groupId?: string | null): PriceTier[] {
  return book.tiers
    .filter(t => t.productId === productId && (!t.priceGroupId || t.priceGroupId === groupId))
    .sort((a, b) => a.minQuantity - b.minQuantity);
}
