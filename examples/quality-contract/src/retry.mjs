export function retrySettings({attempts=3,backoffMs=100}={}) {
  if(!Number.isInteger(attempts) || attempts < 1 || attempts > 6)throw new RangeError('attempts must be an integer from 1 to 6');
  if(typeof backoffMs !== 'number' || !Number.isFinite(backoffMs) || backoffMs < 0 || backoffMs > 2000)throw new RangeError('backoffMs must be a finite number from 0 to 2000');
  return {attempts,backoffMs,retryBudgetMs:(attempts-1)*backoffMs};
}
