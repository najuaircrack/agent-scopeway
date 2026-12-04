export function readDependencies(catalog, id) {
  return catalog[id] ?? [];
}
