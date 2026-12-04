const schemaMaps = ['$defs', 'definitions', 'properties', 'patternProperties', 'dependentSchemas'];
const schemaArrays = ['allOf', 'anyOf', 'oneOf', 'prefixItems'];
const schemaValues = ['items', 'contains', 'additionalProperties', 'unevaluatedProperties', 'unevaluatedItems', 'propertyNames', 'not', 'if', 'then', 'else'];
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const pointerPart = value => value.replaceAll('~', '~0').replaceAll('/', '~1');

// This checks local structural hazards only. Development tests compile the
// schemas with a standards validator and validate records emitted by the CLI.
export function schemaStructureErrors(schema) {
  const errors = [];
  function visit(value, pointer) {
    if (typeof value === 'boolean') return;
    if (!object(value)) {
      errors.push({ pointer, message: 'A schema must be an object or boolean' });
      return;
    }
    if (typeof value.$ref === 'string' && value.$ref.startsWith('#/')) {
      let target = schema;
      try {
        const parts = decodeURIComponent(value.$ref.slice(2)).split('/');
        for (const part of parts) {
          const key = part.replaceAll('~1', '/').replaceAll('~0', '~');
          target = object(target) || Array.isArray(target) ? Object.hasOwn(target, key) ? target[key] : undefined : undefined;
        }
      } catch { target = undefined; }
      if (!object(target) && typeof target !== 'boolean') errors.push({ pointer, message: `Unresolved local schema reference: ${value.$ref}` });
    }
    if (value.additionalProperties === false && Array.isArray(value.required)) {
      const patterns = Object.keys(value.patternProperties ?? {}).map(pattern => new RegExp(pattern, 'u'));
      for (const name of value.required) {
        if (!Object.hasOwn(value.properties ?? {}, name) && !patterns.some(pattern => pattern.test(name))) {
          errors.push({ pointer, message: `Required property is forbidden by additionalProperties: ${name}` });
        }
      }
    }
    for (const keyword of schemaMaps) {
      if (object(value[keyword])) for (const [name, child] of Object.entries(value[keyword])) visit(child, `${pointer}/${keyword}/${pointerPart(name)}`);
    }
    for (const keyword of schemaArrays) {
      if (Array.isArray(value[keyword])) value[keyword].forEach((child, index) => visit(child, `${pointer}/${keyword}/${index}`));
    }
    for (const keyword of schemaValues) if (Object.hasOwn(value, keyword)) visit(value[keyword], `${pointer}/${keyword}`);
  }
  visit(schema, '#');
  return errors;
}
