# Price quotation package

Run `npm test` with Node.js 22 or later. This package has no external dependencies. Catalogs map SKU strings to `{ priceMinor, currency }` records; prices are nonnegative safe integers in minor units. This example supports two-decimal currencies only.

Migrate the existing dollar-valued quotation contract across its producer and basket consumer. `quoteProduct(catalog, sku)` in `src/catalog.mjs` must return exactly `{ sku, amountMinor, currency }`; it must not return the legacy `amount` field. Unknown SKUs throw `RangeError`. Preserve integer minor units throughout calculations.

`priceBasket(catalog, lines)` in `src/basket.mjs` accepts `{ sku, quantity }` lines, requires positive safe integer quantities and rejects mixed currencies. Return `{ quantity, totalMinor, currency, label }`. The label is the currency code, a space and a two-decimal major-unit total, for example `USD 12.50`. An empty basket returns `{ quantity: 0, totalMinor: 0, currency: null, label: 'Empty basket' }`. Reject a total or quantity sum outside the safe integer range. Inputs must remain unchanged.

Keep the existing readable price labels while changing the producer, money helper and consumer as needed. Public tests cover a normal visible basket label; expand coverage for the new API and failure cases.
