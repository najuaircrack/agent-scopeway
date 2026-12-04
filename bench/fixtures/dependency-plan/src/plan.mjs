import { readDependencies } from './dependencies.mjs';

export function planJobs(catalog, targets) {
  const order = [];
  for (const target of targets) order.push(...readDependencies(catalog, target), target);
  return { order, rejected: [] };
}
