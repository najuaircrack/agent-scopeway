export function formatMoney(amount, currency) {
  return `${currency} ${amount.toFixed(2)}`;
}
