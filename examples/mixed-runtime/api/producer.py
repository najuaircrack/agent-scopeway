import math


def make_reading(identifier: str, value_ms: float | None) -> dict:
    if not isinstance(identifier, str) or not identifier.strip():
        raise ValueError("Reading needs an id")
    if value_ms is not None and (
        type(value_ms) not in (int, float) or not math.isfinite(value_ms) or value_ms < 0
    ):
        raise ValueError("Reading value must be nonnegative milliseconds or None")
    return {"id": identifier, "valueMs": value_ms}
