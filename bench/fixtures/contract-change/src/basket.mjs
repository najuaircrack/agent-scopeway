import { quoteProduct } from './catalog.mjs';
import { formatMoney } from './money.mjs';

export function priceBasket(catalog, lines) {
  if (!lines.length) return { quantity: 0, label: 'Empty basket' };
  let quantity = 0, total = 0, currency = null;
  for (const line of lines) {
    if (!Number.isSafeInteger(line.quantity) || line.quantity < 1) throw new RangeError('Invalid quantity');
    const quote = quoteProduct(catalog, line.sku);
    if (currency && currency !== quote.currency) throw new RangeError('Mixed currencies');
    currency = quote.currency;
    quantity += line.quantity;
    total += quote.amount * line.quantity;
  }
  return { quantity, label: formatMoney(total, currency) };
}
