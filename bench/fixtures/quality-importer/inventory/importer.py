from .parser import parse_lines
from .ledger import apply_records


def import_adjustments(text, inventory):
    parsed = parse_lines(text)
    result = apply_records(inventory, parsed["records"])
    return {"inventory": result["inventory"], "applied": result["applied"],
            "errors": parsed["errors"] + result["errors"]}
