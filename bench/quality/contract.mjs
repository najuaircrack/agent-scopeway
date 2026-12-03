const catalog=`export function quoteProduct(catalog, sku) {
  if (!Object.hasOwn(catalog, sku)) throw new RangeError('Unknown SKU');
  const item = catalog[sku];
  if (!Number.isSafeInteger(item.priceMinor) || item.priceMinor < 0) throw new RangeError('Invalid price');
  return { sku, amountMinor: item.priceMinor, currency: item.currency };
}
`;
const money=`export function formatMoney(amountMinor, currency) {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) throw new RangeError('Invalid amount');
  const value = BigInt(amountMinor);
  return currency + ' ' + value / 100n + '.' + String(value % 100n).padStart(2, '0');
}
`;
const basket=`import { quoteProduct } from './catalog.mjs';
import { formatMoney } from './money.mjs';
export function priceBasket(catalog, lines) {
  if (!lines.length) return { quantity: 0, totalMinor: 0, currency: null, label: 'Empty basket' };
  let quantity = 0, totalMinor = 0, currency = null, first = true;
  for (const line of lines) {
    const count = line.quantity;
    if (!Number.isSafeInteger(count) || count < 1) throw new RangeError('Invalid quantity');
    const quote = quoteProduct(catalog, line.sku);
    if (!first && currency !== quote.currency) throw new RangeError('Mixed currencies');
    first = false;
    currency = quote.currency;
    quantity += count;
    const lineTotal = quote.amountMinor * count;
    if (!Number.isSafeInteger(quantity) || !Number.isSafeInteger(lineTotal) || !Number.isSafeInteger(totalMinor + lineTotal)) throw new RangeError('Unsafe arithmetic');
    totalMinor += lineTotal;
  }
  return { quantity, totalMinor, currency, label: formatMoney(totalMinor, currency) };
}
`;

export const contractCase={
  id:'contract-change',language:'javascript',fixture:'bench/fixtures/contract-change',sourceDirectory:'src',testDirectory:'test',testExtension:'.test.mjs',
  sources:['src/catalog.mjs','src/money.mjs','src/basket.mjs'],
  reference:{'src/catalog.mjs':catalog,'src/money.mjs':money,'src/basket.mjs':basket},probe:'bench/quality/probe-contract.mjs',
  families:[
    {id:'quotation',title:'Exact quotation API'}, {id:'totals',title:'Real consumer arithmetic'},
    {id:'boundaries',title:'Accepted boundaries and precision'}, {id:'strictness',title:'Rejected values and error policy'},
    {id:'preservation',title:'Caller input preservation'}, {id:'composition',title:'Complete output and nonexample currencies'}
  ]
};
function mutation(id,family,file,before,after) {
  const source=contractCase.reference[file];
  if(source.split(before).length!==2)throw new Error(`Ambiguous quality mutation: ${id}`);
  return {id,family,files:{[file]:source.replace(before,after)}};
}
contractCase.mutants=[
  mutation('retired-amount-field','quotation','src/catalog.mjs','return { sku, amountMinor: item.priceMinor, currency: item.currency };','return { sku, amountMinor: item.priceMinor, amount: item.priceMinor / 100, currency: item.currency };'),
  mutation('producer-major-units','quotation','src/catalog.mjs','amountMinor: item.priceMinor,','amountMinor: item.priceMinor / 100,'),
  mutation('quantity-not-multiplied','totals','src/basket.mjs','quote.amountMinor * count','quote.amountMinor'),
  mutation('later-lines-dropped','totals','src/basket.mjs','for (const line of lines)','for (const line of lines.slice(0, 1))'),
  mutation('valid-maximum-quantity-rejected','boundaries','src/basket.mjs','!Number.isSafeInteger(count) || count < 1','!Number.isSafeInteger(count) || count < 1 || count === Number.MAX_SAFE_INTEGER'),
  mutation('large-minor-unit-rounding','boundaries','src/money.mjs',"return currency + ' ' + value / 100n + '.' + String(value % 100n).padStart(2, '0');","return currency + ' ' + (amountMinor / 100).toFixed(2);"),
  mutation('valid-maximum-price-rejected','boundaries','src/catalog.mjs','item.priceMinor < 0','item.priceMinor < 0 || item.priceMinor === Number.MAX_SAFE_INTEGER'),
  mutation('quantity-coercion','strictness','src/basket.mjs','const count = line.quantity;','const count = Number(line.quantity);'),
  mutation('wrong-unknown-error-type','strictness','src/catalog.mjs',"throw new RangeError('Unknown SKU')","throw new TypeError('Unknown SKU')"),
  mutation('mixed-currency-accepted','strictness','src/basket.mjs','if (!first && currency !== quote.currency)','if (false && currency !== quote.currency)'),
  mutation('caller-lines-reversed','preservation','src/basket.mjs','  for (const line of lines) {','  lines.reverse();\n  for (const line of lines) {'),
  mutation('catalog-record-written','preservation','src/catalog.mjs','  return { sku,','  item.wasQuoted = true;\n  return { sku,'),
  mutation('empty-metadata-omitted','composition','src/basket.mjs',"{ quantity: 0, totalMinor: 0, currency: null, label: 'Empty basket' }","{ quantity: 0, label: 'Empty basket' }"),
  mutation('retired-total-returned','composition','src/basket.mjs','return { quantity, totalMinor, currency, label:','return { quantity, totalMinor, total: totalMinor / 100, currency, label:'),
  mutation('nonexample-currency-lost','composition','src/basket.mjs','return { quantity, totalMinor, currency, label:',"return { quantity, totalMinor, currency: 'USD', label:")
];
