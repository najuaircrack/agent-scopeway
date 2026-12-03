import json


def parse_lines(text):
    records = []
    for number, line in enumerate(filter(str.strip, text.splitlines()), 1):
        row = json.loads(line)
        records.append({"line": number, "id": str(row["id"]).strip(),
                        "sku": str(row["sku"]).strip(), "delta": int(row["delta"])})
    return {"records": records, "errors": []}
