def apply_records(inventory, records):
    updated = dict(inventory)
    applied = []
    for record in records:
        sku = record["sku"]
        updated[sku] = updated.get(sku, 0) + record["delta"]
        applied.append({**record, "quantity": updated[sku]})
    return {"inventory": updated, "applied": applied, "errors": []}
