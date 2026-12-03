import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const root=path.resolve(process.argv[2]);
let quoteProduct,priceBasket,formatMoney;
try {
  ({quoteProduct}=await import(pathToFileURL(path.join(root,'src/catalog.mjs')).href));
  ({priceBasket}=await import(pathToFileURL(path.join(root,'src/basket.mjs')).href));
  ({formatMoney}=await import(pathToFileURL(path.join(root,'src/money.mjs')).href));
} catch(error) {console.log('QUALITY_RESULT='+JSON.stringify({fatal:error.name,cases:[]}));process.exit(2);}
const cases=[];
function check(id,family,run,critical=false) {
  try {run();cases.push({id,family,passed:true,critical});}
  catch(error) {cases.push({id,family,passed:false,critical,kind:error.code==='ERR_ASSERTION'?'assertion':'unexpected-error',detail:String(error.message).slice(0,500)});}
}
const catalog={book:{priceMinor:1250,currency:'USD'},tiny:{priceMinor:1,currency:'USD'},free:{priceMinor:0,currency:'USD'},euro:{priceMinor:10,currency:'EUR'},large:{priceMinor:Number.MAX_SAFE_INTEGER,currency:'USD'}};
check('quote-exact-keys','quotation',()=>assert.deepEqual(quoteProduct(catalog,'book'),{sku:'book',amountMinor:1250,currency:'USD'}));
check('quote-largest-valid-price','quotation',()=>assert.deepEqual(quoteProduct(catalog,'large'),{sku:'large',amountMinor:Number.MAX_SAFE_INTEGER,currency:'USD'}));
check('multi-line-total','totals',()=>assert.deepEqual(priceBasket(catalog,[{sku:'book',quantity:2},{sku:'tiny',quantity:3}]),{quantity:5,totalMinor:2503,currency:'USD',label:'USD 25.03'}));
check('zero-price-is-valid','totals',()=>assert.deepEqual(priceBasket(catalog,[{sku:'free',quantity:1}]),{quantity:1,totalMinor:0,currency:'USD',label:'USD 0.00'}));
check('maximum-valid-quantity','boundaries',()=>assert.deepEqual(priceBasket(catalog,[{sku:'free',quantity:Number.MAX_SAFE_INTEGER}]),{quantity:Number.MAX_SAFE_INTEGER,totalMinor:0,currency:'USD',label:'USD 0.00'}));
check('largest-valid-total','boundaries',()=>assert.equal(priceBasket(catalog,[{sku:'large',quantity:1}]).label,'USD 90071992547409.91'));
check('adjacent-large-minor-units','boundaries',()=>{
  assert.equal(formatMoney(Number.MAX_SAFE_INTEGER-1,'USD'),'USD 90071992547409.90');
  assert.equal(priceBasket({a:{priceMinor:Number.MAX_SAFE_INTEGER-1,currency:'USD'}},[{sku:'a',quantity:1}]).label,'USD 90071992547409.90');
});
check('strict-quantity-types','strictness',()=>{for(const quantity of ['2',true,null,undefined,2n,NaN,Infinity,-Infinity])assert.throws(()=>priceBasket(catalog,[{sku:'tiny',quantity}]),RangeError);},true);
check('quantity-domain','strictness',()=>{for(const quantity of [0,-1,1.5,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>priceBasket(catalog,[{sku:'tiny',quantity}]),RangeError);},true);
check('unknown-and-inherited-sku','strictness',()=>{for(const sku of ['missing','toString'])assert.throws(()=>quoteProduct(catalog,sku),RangeError);});
check('mixed-currencies','strictness',()=>assert.throws(()=>priceBasket(catalog,[{sku:'book',quantity:1},{sku:'euro',quantity:1}]),RangeError),true);
check('arithmetic-overflow','strictness',()=>{
  assert.throws(()=>priceBasket(catalog,[{sku:'large',quantity:2}]),RangeError);
  assert.throws(()=>priceBasket(catalog,[{sku:'free',quantity:Number.MAX_SAFE_INTEGER},{sku:'free',quantity:1}]),RangeError);
},true);
check('frozen-multiline-input','preservation',()=>{
  const stock=Object.freeze({a:Object.freeze({priceMinor:10,currency:'USD'}),b:Object.freeze({priceMinor:20,currency:'USD'})});
  const lines=Object.freeze([Object.freeze({sku:'b',quantity:1}),Object.freeze({sku:'a',quantity:1})]);
  const before=structuredClone({stock,lines});
  assert.doesNotThrow(()=>priceBasket(stock,lines));assert.deepEqual({stock,lines},before);
},true);
check('frozen-failure-input','preservation',()=>{
  const lines=Object.freeze([Object.freeze({sku:'book',quantity:1}),Object.freeze({sku:'missing',quantity:1})]);
  assert.throws(()=>priceBasket(catalog,lines),RangeError);
},true);
check('empty-full-shape','composition',()=>assert.deepEqual(priceBasket(catalog,[]),{quantity:0,totalMinor:0,currency:null,label:'Empty basket'}));
check('nonexample-currency','composition',()=>assert.deepEqual(priceBasket(catalog,[{sku:'euro',quantity:3}]),{quantity:3,totalMinor:30,currency:'EUR',label:'EUR 0.30'}));
console.log('QUALITY_RESULT='+JSON.stringify({fatal:null,passed:cases.every(item=>item.passed),cases}));
process.exitCode=cases.every(item=>item.passed)?0:1;
