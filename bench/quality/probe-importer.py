import ast
import copy
import importlib
import json
import pathlib
import sys

root = pathlib.Path(sys.argv[1]).resolve()
if len(sys.argv) > 2 and sys.argv[2] == "--syntax":
    for name in ("parser", "ledger", "importer"):
        ast.parse((root / "inventory" / (name + ".py")).read_text(encoding="utf-8"))
    print("QUALITY_RESULT=" + json.dumps({"syntaxValid": True}))
    raise SystemExit(0)

sys.path.insert(0, str(root))
try:
    parse_lines = importlib.import_module("inventory.parser").parse_lines
    apply_records = importlib.import_module("inventory.ledger").apply_records
    import_adjustments = importlib.import_module("inventory.importer").import_adjustments
except Exception as error:
    print("QUALITY_RESULT=" + json.dumps({"fatal": type(error).__name__, "cases": []}))
    raise SystemExit(2)

cases = []


def check(name, family, run, critical=False):
    try:
        run()
        cases.append({"id": name, "family": family, "passed": True, "critical": critical})
    except Exception as error:
        cases.append({"id": name, "family": family, "passed": False, "critical": critical,
                      "kind": "assertion" if isinstance(error, AssertionError) else "unexpected-error",
                      "detail": str(error)[:500]})


def equal(actual, expected):
    assert actual == expected, (actual, expected)


def row(event_id="x", sku="book", delta=1, **extra):
    return json.dumps({"id": event_id, "sku": sku, "delta": delta, **extra}, ensure_ascii=False)


def applied(line, event_id, sku, delta, quantity):
    return {"line": line, "id": event_id, "sku": sku, "delta": delta, "quantity": quantity}


def outcome(stock, applied_rows=None, errors=None):
    return {"inventory": stock, "applied": applied_rows or [], "errors": errors or []}


def error(line, code):
    return {"line": line, "code": code}


check("one-row-exact-shape", "shape", lambda: equal(
    import_adjustments(row(delta=2), {"book": 5}),
    outcome({"book": 7}, [applied(1, "x", "book", 2, 7)])))
check("sequential-row-quantities", "shape", lambda: equal(
    import_adjustments(row("a", delta=2) + "\n" + row("b", delta=-1), {"book": 5}),
    outcome({"book": 6}, [applied(1, "a", "book", 2, 7), applied(2, "b", "book", -1, 6)])))
check("empty-shape", "shape", lambda: equal(import_adjustments("", {"book": 0}), outcome({"book": 0})))
check("extra-fields-ignored", "shape", lambda: equal(
    import_adjustments(row(extra="ignored"), {"book": 2}),
    outcome({"book": 3}, [applied(1, "x", "book", 1, 3)])))
oversized_integer = "9" * 5000
check("oversized-integer-in-ignored-field", "shape", lambda: equal(
    import_adjustments('{"id":"x","sku":"book","delta":1,"extra":' + oversized_integer + '}', {"book": 2}),
    outcome({"book": 3}, [applied(1, "x", "book", 1, 3)])))

for name, delta in [("boolean", True), ("fractional-json-number", 1.0), ("string", "1"), ("null", None), ("array", []), ("object", {})]:
    check("delta-" + name, "types", lambda value=delta: equal(
        import_adjustments(row(delta=value), {"book": 5}), outcome({"book": 5}, errors=[error(1, "invalid_record")])), True)
for name, record in [("missing-delta", {"id": "a", "sku": "book"}), ("nonstring-id", {"id": 4, "sku": "book", "delta": 1}),
                     ("nonstring-sku", {"id": "a", "sku": None, "delta": 1}), ("non-object", [1, 2])]:
    check(name, "types", lambda value=record: equal(import_adjustments(json.dumps(value), {"book": 5}),
          outcome({"book": 5}, errors=[error(1, "invalid_record")])) )


def nonstring_text():
    for value in [None, 1, [], b"{}"]:
        try:
            parse_lines(value)
        except TypeError:
            continue
        raise AssertionError("Non-string text did not raise TypeError")


check("text-type", "types", nonstring_text)
check("physical-crlf-and-blank-lines", "diagnostics", lambda: equal(
    import_adjustments("\r\n \t\r\n" + row("a") + "\r\nBAD\r\n" + row("b") + "\r\n", {"book": 0}),
    outcome({"book": 2}, [applied(3, "a", "book", 1, 1), applied(5, "b", "book", 1, 2)], [error(4, "invalid_json")])))
check("parse-failure-does-not-stop-later-row", "diagnostics", lambda: equal(
    import_adjustments("{\n" + row("later"), {"book": 0}),
    outcome({"book": 1}, [applied(2, "later", "book", 1, 1)], [error(1, "invalid_json")])))
for constant in ["NaN", "Infinity", "-Infinity"]:
    check("constant-" + constant, "diagnostics", lambda value=constant: equal(
        import_adjustments('{"id":"a","sku":"book","delta":' + value + '}', {"book": 5}),
        outcome({"book": 5}, errors=[error(1, "invalid_json")])))
check("unicode-separators-inside-json-strings", "diagnostics", lambda: equal(
    import_adjustments(row("left\u0085middle\u2028right", "book\u2029part") + "\r\n" + row("next"),
                       {"book\u2029part": 0, "book": 0}),
    outcome({"book\u2029part": 1, "book": 1},
            [applied(1, "left\u0085middle\u2028right", "book\u2029part", 1, 1), applied(2, "next", "book", 1, 1)])))
check("normalized-strings", "normalization", lambda: equal(
    import_adjustments(row("  a  ", " book ", 2), {"book": 1}), outcome({"book": 3}, [applied(1, "a", "book", 2, 3)])))
check("unfamiliar-identifiers", "normalization", lambda: equal(
    import_adjustments(row("事件/7", "Ω/widget", 1), {"Ω/widget": 0}),
    outcome({"Ω/widget": 1}, [applied(1, "事件/7", "Ω/widget", 1, 1)])))
check("blank-identifier", "normalization", lambda: equal(import_adjustments(row("  "), {"book": 0}),
    outcome({"book": 0}, errors=[error(1, "invalid_record")])))
check("duplicate-success", "idempotency", lambda: equal(import_adjustments(row(" a ") + "\n" + row("a"), {"book": 0}),
    outcome({"book": 1}, [applied(1, "a", "book", 1, 1)], [error(2, "duplicate_id")])), True)
check("failed-id-can-retry", "idempotency", lambda: equal(import_adjustments(row("a", "missing") + "\n" + row("a"), {"book": 0}),
    outcome({"book": 1}, [applied(2, "a", "book", 1, 1)], [error(1, "unknown_sku")])), True)
check("out-of-range-id-can-retry", "idempotency", lambda: equal(import_adjustments(row("a", delta=-1) + "\n" + row("a"), {"book": 0}),
    outcome({"book": 1}, [applied(2, "a", "book", 1, 1)], [error(1, "out_of_range")])), True)
check("duplicate-precedes-sku-policy", "idempotency", lambda: equal(import_adjustments(row("a") + "\n" + row("a", "missing"), {"book": 0}),
    outcome({"book": 1}, [applied(1, "a", "book", 1, 1)], [error(2, "duplicate_id")])))
check("validation-precedes-duplicate", "idempotency", lambda: equal(import_adjustments(row("a") + "\n" + row("a", delta=True), {"book": 0}),
    outcome({"book": 1}, [applied(1, "a", "book", 1, 1)], [error(2, "invalid_record")])))


def per_call_state():
    expected = outcome({"book": 1}, [applied(1, "a", "book", 1, 1)])
    equal(import_adjustments(row("a"), {"book": 0}), expected)
    equal(import_adjustments(row("a"), {"book": 0}), expected)


check("ids-do-not-leak-between-calls", "idempotency", per_call_state)
for delta, start, end in [(0, 0, 0), (-10000, 10000, 0), (10000, 990000, 1000000)]:
    check("accepted-boundary-" + str(delta), "bounds", lambda value=delta, before=start, after=end: equal(
        import_adjustments(row(delta=value), {"book": before}), outcome({"book": after}, [applied(1, "x", "book", value, after)])))
for delta in [-10001, 10001]:
    check("delta-outside-" + str(delta), "bounds", lambda value=delta: equal(import_adjustments(row(delta=value), {"book": 20000}),
          outcome({"book": 20000}, errors=[error(1, "invalid_record")])), True)
check("oversized-integer-in-delta", "bounds", lambda: equal(
    import_adjustments('{"id":"x","sku":"book","delta":' + oversized_integer + '}\n' + row(), {"book": 0}),
    outcome({"book": 1}, [applied(2, "x", "book", 1, 1)], [error(1, "invalid_record")])))
for delta, start in [(-1, 0), (1, 1000000)]:
    check("stock-outside-" + str(start), "bounds", lambda value=delta, before=start: equal(import_adjustments(row(delta=value), {"book": before}),
          outcome({"book": before}, errors=[error(1, "out_of_range")])), True)
check("unknown-sku-not-created", "bounds", lambda: equal(import_adjustments(row(sku="missing"), {"book": 0}),
    outcome({"book": 0}, errors=[error(1, "unknown_sku")])), True)


def preserved_inputs():
    stock = {"book": 5}
    records = [{"line": 1, "id": "a", "sku": "book", "delta": 1}, {"line": 2, "id": "b", "sku": "missing", "delta": 1}]
    before = copy.deepcopy((stock, records))
    result = apply_records(stock, records)
    equal((stock, records), before)
    assert result["inventory"] is not stock
    result["inventory"]["book"] = 999
    equal((stock, records), before)


def empty_detachment():
    stock = {"book": 0}
    result = import_adjustments("\n \n", stock)
    assert result["inventory"] is not stock
    result["inventory"]["book"] = 9
    equal(stock, {"book": 0})


check("caller-input-and-return-detachment", "preservation", preserved_inputs, True)
check("empty-result-detached", "preservation", empty_detachment, True)
check("combined-errors-in-physical-order", "composition", lambda: equal(
    import_adjustments(row("unknown", "missing") + "\n{\n" + row("good") + "\n" + row("low", delta=-2), {"book": 0}),
    outcome({"book": 1}, [applied(3, "good", "book", 1, 1)], [error(1, "unknown_sku"), error(2, "invalid_json"), error(4, "out_of_range")])) )
check("parser-contract", "composition", lambda: equal(parse_lines("\n" + row(" a ", " book ", 0) + "\n[]"),
    {"records": [{"line": 2, "id": "a", "sku": "book", "delta": 0}], "errors": [error(3, "invalid_record")]}))
check("ledger-contract", "composition", lambda: equal(apply_records({"book": 0}, [{"line": 4, "id": "a", "sku": "book", "delta": 0}]),
    outcome({"book": 0}, [applied(4, "a", "book", 0, 0)])))

print("QUALITY_RESULT=" + json.dumps({"fatal": None, "passed": all(case["passed"] for case in cases), "cases": cases}, ensure_ascii=False))
raise SystemExit(0 if all(case["passed"] for case in cases) else 1)
