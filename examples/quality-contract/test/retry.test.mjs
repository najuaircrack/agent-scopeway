import test from 'node:test';
import assert from 'node:assert/strict';
import {retrySettings} from '../src/retry.mjs';

const cases = [
  ['input.attempts.valid',()=>assert.equal(retrySettings({attempts:2}).attempts,2)],
  ['input.attempts.missing',()=>assert.equal(retrySettings({backoffMs:20}).attempts,3)],
  ['input.attempts.default',()=>assert.equal(retrySettings().attempts,3)],
  ['input.attempts.null',()=>assert.throws(()=>retrySettings({attempts:null}),RangeError)],
  ['input.attempts.type-string',()=>assert.throws(()=>retrySettings({attempts:'3'}),RangeError)],
  ['input.attempts.type-boolean',()=>assert.throws(()=>retrySettings({attempts:true}),RangeError)],
  ['input.attempts.type-array',()=>assert.throws(()=>retrySettings({attempts:[]}),RangeError)],
  ['input.attempts.type-object',()=>assert.throws(()=>retrySettings({attempts:{}}),RangeError)],
  ['input.attempts.nonfinite-nan',()=>assert.throws(()=>retrySettings({attempts:NaN}),RangeError)],
  ['input.attempts.nonfinite-positive-infinity',()=>assert.throws(()=>retrySettings({attempts:Infinity}),RangeError)],
  ['input.attempts.nonfinite-negative-infinity',()=>assert.throws(()=>retrySettings({attempts:-Infinity}),RangeError)],
  ['input.attempts.fractional',()=>assert.throws(()=>retrySettings({attempts:2.5}),RangeError)],
  ['input.attempts.minimum',()=>assert.equal(retrySettings({attempts:1}).attempts,1)],
  ['input.attempts.below-minimum',()=>assert.throws(()=>retrySettings({attempts:0}),RangeError)],
  ['input.attempts.maximum',()=>assert.equal(retrySettings({attempts:6}).attempts,6)],
  ['input.attempts.above-maximum',()=>assert.throws(()=>retrySettings({attempts:7}),RangeError)],
  ['input.backoff-ms.valid',()=>assert.equal(retrySettings({backoffMs:25}).backoffMs,25)],
  ['input.backoff-ms.missing',()=>assert.equal(retrySettings({attempts:2}).backoffMs,100)],
  ['input.backoff-ms.default',()=>assert.equal(retrySettings().backoffMs,100)],
  ['input.backoff-ms.null',()=>assert.throws(()=>retrySettings({backoffMs:null}),RangeError)],
  ['input.backoff-ms.type-string',()=>assert.throws(()=>retrySettings({backoffMs:'100'}),RangeError)],
  ['input.backoff-ms.type-boolean',()=>assert.throws(()=>retrySettings({backoffMs:false}),RangeError)],
  ['input.backoff-ms.type-array',()=>assert.throws(()=>retrySettings({backoffMs:[]}),RangeError)],
  ['input.backoff-ms.type-object',()=>assert.throws(()=>retrySettings({backoffMs:{}}),RangeError)],
  ['input.backoff-ms.nonfinite-nan',()=>assert.throws(()=>retrySettings({backoffMs:NaN}),RangeError)],
  ['input.backoff-ms.nonfinite-positive-infinity',()=>assert.throws(()=>retrySettings({backoffMs:Infinity}),RangeError)],
  ['input.backoff-ms.nonfinite-negative-infinity',()=>assert.throws(()=>retrySettings({backoffMs:-Infinity}),RangeError)],
  ['input.backoff-ms.fractional',()=>assert.equal(retrySettings({backoffMs:0.5}).backoffMs,0.5)],
  ['input.backoff-ms.minimum',()=>assert.equal(retrySettings({backoffMs:0}).backoffMs,0)],
  ['input.backoff-ms.below-minimum',()=>assert.throws(()=>retrySettings({backoffMs:-1}),RangeError)],
  ['input.backoff-ms.maximum',()=>assert.equal(retrySettings({backoffMs:2000}).backoffMs,2000)],
  ['input.backoff-ms.above-maximum',()=>assert.throws(()=>retrySettings({backoffMs:2001}),RangeError)],
  ['behavior.retry-budget',()=>assert.deepEqual(retrySettings({attempts:4,backoffMs:0.5}),{attempts:4,backoffMs:0.5,retryBudgetMs:1.5})]
];

for(const [name,check] of cases)test(name,check);
