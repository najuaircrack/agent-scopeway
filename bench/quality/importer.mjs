const parser = `import json

def _reject_constant(value):
    raise ValueError("Nonstandard JSON constant")

def _parse_integer(value):
    if len(value.removeprefix("-")) > 5:
        return 10001
    return int(value)

def parse_lines(text):
    if not isinstance(text, str):
        raise TypeError("text must be a string")
    records, errors = [], []
    for number, raw in enumerate(text.split("\\n"), 1):
        if not raw.strip():
            continue
        try:
            row = json.loads(raw, parse_int=_parse_integer, parse_constant=_reject_constant)
        except (ValueError, TypeError):
            errors.append({"line": number, "code": "invalid_json"})
            continue
        if not isinstance(row, dict):
            errors.append({"line": number, "code": "invalid_record"})
            continue
        event_id, sku, delta = row.get("id"), row.get("sku"), row.get("delta")
        if not isinstance(event_id, str) or not isinstance(sku, str):
            errors.append({"line": number, "code": "invalid_record"})
            continue
        event_id, sku = event_id.strip(), sku.strip()
        if not event_id or not sku or type(delta) is not int or not -10000 <= delta <= 10000:
            errors.append({"line": number, "code": "invalid_record"})
            continue
        records.append({"line": number, "id": event_id, "sku": sku, "delta": delta})
    return {"records": records, "errors": errors}
`;
const ledger = `def apply_records(inventory, records):
    updated = dict(inventory)
    applied, errors, seen = [], [], set()
    for record in records:
        event_id, sku, delta = record["id"], record["sku"], record["delta"]
        if event_id in seen:
            errors.append({"line": record["line"], "code": "duplicate_id"})
            continue
        if sku not in updated:
            errors.append({"line": record["line"], "code": "unknown_sku"})
            continue
        quantity = updated[sku] + delta
        if not 0 <= quantity <= 1000000:
            errors.append({"line": record["line"], "code": "out_of_range"})
            continue
        seen.add(event_id)
        updated[sku] = quantity
        applied.append({**record, "quantity": quantity})
    return {"inventory": updated, "applied": applied, "errors": errors}
`;
const importer = `from .parser import parse_lines
from .ledger import apply_records

def import_adjustments(text, inventory):
    parsed = parse_lines(text)
    result = apply_records(inventory, parsed["records"])
    errors = sorted(parsed["errors"] + result["errors"], key=lambda row: row["line"])
    return {"inventory": result["inventory"], "applied": result["applied"], "errors": errors}
`;

export const importerCase = {
  id:'quality-importer',language:'python',fixture:'bench/fixtures/quality-importer',sourceDirectory:'inventory',testDirectory:'tests',testExtension:'.py',
  sources:['inventory/parser.py','inventory/ledger.py','inventory/importer.py'],
  reference:{'inventory/parser.py':parser,'inventory/ledger.py':ledger,'inventory/importer.py':importer},
  probe:'bench/quality/probe-importer.py',
  families:[
    {id:'shape',title:'Exact output, valid rows and producer/consumer integration'},
    {id:'types',title:'Strict fields and JSON types'},
    {id:'diagnostics',title:'Physical lines and parse failure recovery'},
    {id:'normalization',title:'Normalization and unfamiliar identifiers'},
    {id:'idempotency',title:'Duplicate precedence and retry after a failed row'},
    {id:'bounds',title:'Allowed boundaries and rejected state transitions'},
    {id:'preservation',title:'Detached results and preserved caller input'},
    {id:'composition',title:'Complete and ordered combined outcomes'}
  ]
};

function mutation(id,family,file,before,after) {
  const source=importerCase.reference[file];
  if(source.split(before).length!==2)throw new Error(`Ambiguous quality mutation: ${id}`);
  return {id,family,files:{[file]:source.replace(before,after)}};
}

importerCase.mutants = [
  mutation('missing-applied-row','shape','inventory/ledger.py','"applied": applied,','"applied": applied[:-1],'),
  mutation('old-quantity-in-output','shape','inventory/ledger.py','{**record, "quantity": quantity}','{**record, "quantity": inventory[sku]}'),
  mutation('booleans-accepted','types','inventory/parser.py','type(delta) is not int','not isinstance(delta, int)'),
  mutation('fractional-values-accepted','types','inventory/parser.py','type(delta) is not int','type(delta) not in (int, float)'),
  mutation('nonstandard-json-not-classified','diagnostics','inventory/parser.py','json.loads(raw, parse_int=_parse_integer, parse_constant=_reject_constant)','json.loads(raw, parse_int=_parse_integer)'),
  mutation('blank-lines-not-counted','diagnostics','inventory/parser.py','enumerate(text.split("\\n"), 1)','enumerate(filter(str.strip, text.split("\\n")), 1)'),
  mutation('id-not-trimmed','normalization','inventory/parser.py','event_id, sku = event_id.strip(), sku.strip()','event_id, sku = event_id, sku.strip()'),
  mutation('sku-not-trimmed','normalization','inventory/parser.py','event_id, sku = event_id.strip(), sku.strip()','event_id, sku = event_id.strip(), sku'),
  mutation('duplicate-id-ignored','idempotency','inventory/ledger.py','if event_id in seen:','if False:'),
  mutation('failed-id-reserved','idempotency','inventory/ledger.py','        if sku not in updated:','        seen.add(event_id)\n        if sku not in updated:'),
  mutation('zero-delta-rejected','bounds','inventory/parser.py','not -10000 <= delta <= 10000','(delta == 0 or not -10000 <= delta <= 10000)'),
  mutation('valid-delta-maximum-rejected','bounds','inventory/parser.py','delta <= 10000','delta < 10000'),
  mutation('negative-stock-committed','bounds','inventory/ledger.py','if not 0 <= quantity <= 1000000:','if quantity > 1000000:'),
  mutation('excess-stock-committed','bounds','inventory/ledger.py','if not 0 <= quantity <= 1000000:','if quantity < 0:'),
  mutation('input-inventory-mutated','preservation','inventory/ledger.py','updated = dict(inventory)','updated = inventory'),
  mutation('input-records-mutated','preservation','inventory/ledger.py','        applied.append({**record, "quantity": quantity})','        record["quantity"] = quantity\n        applied.append(record)'),
  mutation('ledger-errors-dropped','composition','inventory/importer.py','sorted(parsed["errors"] + result["errors"], key=lambda row: row["line"])','parsed["errors"]'),
  mutation('parse-errors-dropped','composition','inventory/importer.py','sorted(parsed["errors"] + result["errors"], key=lambda row: row["line"])','result["errors"]'),
  mutation('errors-not-merged-in-line-order','composition','inventory/importer.py','sorted(parsed["errors"] + result["errors"], key=lambda row: row["line"])','parsed["errors"] + result["errors"]')
];
