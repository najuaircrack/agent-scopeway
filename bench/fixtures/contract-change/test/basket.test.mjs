import test from 'node:test';
import assert from 'node:assert/strict';
import { priceBasket } from '../src/basket.mjs';

test('an ordinary basket keeps its human-readable total', () => {
  assert.equal(priceBasket({ book: { priceMinor: 1250, currency: 'USD' } }, [{ sku: 'book', quantity: 1 }]).label, 'USD 12.50');
});
