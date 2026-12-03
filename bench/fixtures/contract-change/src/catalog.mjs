export function quoteProduct(catalog, sku) {
  if (!Object.hasOwn(catalog, sku)) throw new RangeError('Unknown SKU');
  const item = catalog[sku];
  return { sku, amount: item.priceMinor / 100, currency: item.currency };
}
