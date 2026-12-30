"""Decimals, input errors, parameters and traces: shared by every other module."""
from datetime import date
from decimal import ROUND_CEILING, ROUND_HALF_UP, Context, Decimal, InvalidOperation

CONTEXT = Context(prec=28)
PENNY, MICRO = Decimal("0.01"), Decimal("0.000001")
PASS, FAIL, NOT_EVALUATED = "pass", "fail", "not_evaluated"


class InputError(ValueError):
    """Bad input, in words a user can act on. `elements` are the IDs involved."""

    def __init__(self, message, elements=()):
        super().__init__(message)
        self.elements = list(elements)


def dec(value, what="value"):
    """Exact decimal from int, str, Decimal or a short JSON float. Rejects NaN and infinity."""
    if isinstance(value, bool) or not isinstance(value, (int, float, str, Decimal)):
        raise InputError(f"{what} must be a number, not {value!r}")
    try:
        d = Decimal(str(value))
    except InvalidOperation:
        raise InputError(f"{what} must be a number, not {value!r}") from None
    if not d.is_finite():
        raise InputError(f"{what} must be a finite number")
    return d


def non_negative(value, what):
    d = dec(value, what)
    if d < 0:
        raise InputError(f"{what} must not be negative")
    return d


def whole_mm(value, what):
    d = dec(value, what)
    if d != d.to_integral_value():
        raise InputError(f"{what} must be a whole number of millimetres, not {value}")
    return int(d)


def iso_date(value, what):
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise InputError(f"{what} must be a date like 2026-12-28, not {value!r}") from None


def ceil(d):
    return int(d.to_integral_value(rounding=ROUND_CEILING))


def money(d):
    return d.quantize(PENNY, rounding=ROUND_HALF_UP)


def text(d):
    """Plain decimal text for output: at most 6 places, no trailing zeros, no exponent."""
    s = format(d.quantize(MICRO), "f").rstrip("0").rstrip(".")
    return "0" if s == "-0" else s


def metres(mm):
    return Decimal(mm) / 1000


def json_safe(x):
    """Decimals become text; everything else is already JSON."""
    if isinstance(x, Decimal):
        return text(x)
    if isinstance(x, dict):
        return {k: json_safe(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [json_safe(v) for v in x]
    return x


class Params:
    """Read-only parameter set with user overrides. Remembers which values were used."""

    def __init__(self, raw, overrides=None):
        table = raw.get("parameters") if isinstance(raw, dict) else None
        if not isinstance(table, dict):
            raise InputError("parameters must be an object with a 'parameters' table")
        self._table, self._cache = dict(table), {}
        self.used = {}
        for key, value in (overrides or {}).items():
            if key not in table:
                raise InputError(f"Unknown parameter '{key}' in settings.parameterOverrides")
            self._table[key] = {**table[key], "value": value, "source": "Entered by the user", "verification": "user_input"}

    def has(self, key):
        return key in self._table

    def value(self, key):
        if key not in self._table:
            raise InputError(f"Parameter '{key}' is missing from the parameter data")
        self.used[key] = True
        return self._table[key]["value"]

    def num(self, key):
        if key not in self._cache:
            self._cache[key] = non_negative(self.value(key), f"Parameter '{key}'")
        self.used[key] = True
        return self._cache[key]

    def table(self, key):
        v = self.value(key)
        if not isinstance(v, dict):
            raise InputError(f"Parameter '{key}' must be a table")
        return v

    def report(self):
        fields = ("value", "unit", "source", "verification")
        return [{"id": k, **{f: self._table[k].get(f) for f in fields}} for k in sorted(self.used)]


def trace(id, value, unit, formula, inputs=(), parameters=()):
    """docs/03 trace record. `inputs` are (element, value) pairs; `parameters` are (id, value) pairs.
    Source and verification of each parameter are listed once, in the result's `parametersUsed`."""
    return {"id": id, "value": value, "unit": unit, "formula": formula,
            "inputs": [{"element": e, "value": v} for e, v in inputs],
            "parameters": [{"id": p, "value": v} for p, v in parameters]}
