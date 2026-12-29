"""docs/15-worked-example.md, reproduced exactly from its own routes and settings."""
from collections import Counter
from decimal import Decimal as D

from gharsim_core import electrical as el
from gharsim_core.base import Params, metres
from gharsim_core.geometry import Graph, conduit_length, take_off
from gharsim_core.quantities import boq_line

NODES = {"DB": (0, 0, 1800), "T": (0, 0, 3000), "S": (6000, 0, 3000), "SB": (6000, 0, 1200),
         "L1": (8000, 0, 3000), "F1": (8000, 1800, 3000), "L2": (11000, 0, 3000)}
SEGMENTS = {"a": ("DB", "T"), "b": ("T", "S"), "c": ("S", "SB"), "d": ("S", "L1"), "e": ("L1", "F1"), "f": ("L1", "L2")}
OUT = ["SB", "L1", "F1", "L2"]
NETS = [("Live in", "red", ["DB", "SB"]), ("Neutral in", "black", ["DB", "SB"]), ("Earth in", "green", ["DB", "SB"]),
        ("Switched live, light 1", "red", ["SB", "L1"]), ("Switched live, fan", "red", ["SB", "F1"]),
        ("Switched live, light 2", "red", ["SB", "L2"]), ("Neutral out", "black", OUT), ("Earth out", "green", OUT)]


def example():
    graph = Graph(NODES, SEGMENTS)
    nets = [{"id": i, "colour": c, "sizeMm2": "1.5", "terminals": t} for i, c, t in NETS]
    return graph, nets, take_off(graph, nets)


def test_step_1_conduit():
    graph, _, _ = example()
    assert metres(conduit_length(graph)) == D("15.8")


def test_step_2_wire():
    _, nets, _ = example()
    got = [("".join(sorted(n["segments"])), metres(n["lengthMm"]), n["colour"], n["ends"]) for n in nets]
    assert got == [
        ("abc", D("9.0"), "red", 2), ("abc", D("9.0"), "black", 2), ("abc", D("9.0"), "green", 2),
        ("cd", D("3.8"), "red", 2), ("cde", D("5.6"), "red", 2), ("cdf", D("6.8"), "red", 2),
        ("cdef", D("8.6"), "black", 4), ("cdef", D("8.6"), "green", 4)]
    assert sum(n["lengthMm"] for n in nets) == 60400 and sum(n["ends"] for n in nets) == 20


def test_step_3_conductors_and_conduit_size(params):
    _, _, conductors = example()
    assert {s: c.total() for s, c in conductors.items()} == {"a": 3, "b": 3, "c": 8, "d": 5, "e": 3, "f": 3}
    table = params["parameters"]["conduit.max_wires"]["value"]
    size = {s: el.conduit_size(c, table, [20, 25, 32])["sizeMm"] for s, c in conductors.items()}
    assert size == {"a": 20, "b": 20, "c": 25, "d": 20, "e": 20, "f": 20}


def test_steps_4_and_5_allowances_and_purchase(catalogue):
    graph, nets, _ = example()
    tail, wire_waste, pipe_waste = ("t", D("0.15")), ("w", D("0.10")), ("c", D("0.05"))
    figures = lambda l: tuple(l[k] for k in ("theoretical", "installation", "required", "packs", "purchased", "leftover"))
    total = [D(0)] * 3
    for colour, want in {
        "red": ("25.2", "26.4", "29.04", "1", "90", "60.96"),
        "black": ("17.6", "18.5", "20.35", "1", "90", "69.65"),
        "green": ("17.6", "18.5", "20.35", "1", "90", "69.65"),
    }.items():
        mine = [n for n in nets if n["colour"] == colour]
        spec = f"wire.cu.fr.1_5.{colour}"
        line = boq_line(spec, catalogue["specs"][spec], [(n["id"], metres(n["lengthMm"])) for n in mine],
                        ends=sum(n["ends"] for n in mine), tail=tail, wastage=wire_waste)
        assert figures(line) == tuple(map(D, want))
        total = [t + v for t, v in zip(total, figures(line))]
    assert total == [D("60.4"), D("63.4"), D("69.74")]
    pipe = boq_line("conduit.pvc.20", catalogue["specs"]["conduit.pvc.20"], [(s, metres(v)) for s, v in graph.length.items()], wastage=pipe_waste)
    assert figures(pipe) == tuple(map(D, ("15.8", "15.8", "16.59", "6", "18", "1.41")))


def test_step_6_electrical_check(params):
    graph, _, _ = example()
    p = Params(params)
    assert el.apparent_power([(D(12), D("0.9"))] * 2 + [(D(75), D("0.9"))])[0] == 99
    amps = el.current(D(800), D(230), D("0.9"))
    assert round(amps, 2) == D("3.86")
    length = graph.path_length("DB", "SB", "L2")
    assert length == 15800
    hot = el.hot_resistance(D(p.table("cable.resistance_20c")["1.5"]), p.num("cable.temperature_coefficient"), p.num("cable.conductor_max_c"))
    assert hot / D("12.1") == D("1.1965") and round(hot, 2) == D("14.48")
    drop = el.voltage_drop(amps, length, hot, D("0.9"))
    assert round(drop, 2) == D("1.59") and round(drop / 230 * 100, 2) == D("0.69")


def test_the_whole_engine_gives_the_same_bedroom(run):
    """The same bedroom through compute(): the suggested route has the same lengths as the example's."""
    at = lambda i, t, x, y, **k: {"id": i, "type": t, "floor": "g", "x": x, "y": y, **k}
    design = {"schemaVersion": 1, "supply": {"voltage": 230, "phases": 1},
              "floors": [{"id": "g", "ceilingMm": 3000, "rooms": [{"id": "r", "use": "bedroom", "x": 0, "y": 0, "w": 11000, "d": 3000}]}],
              "components": [at("DB", "db", 0, 0), at("SB", "switchboard", 6000, 0), at("L1", "light", 8000, 0, board="SB"),
                             at("F1", "fan", 8000, 1800, board="SB"), at("L2", "light", 11000, 0, board="SB")]}
    r = run(design)
    assert r["summary"]["wireMetres"] == "60.4" and r["summary"]["wireMetresRequired"] == "69.74" and r["summary"]["conduitMetres"] == "15.8"
    assert [round(D(r["circuits"][0][k]), 2) for k in ("voltageDropV", "voltageDropPercent", "connectedW")] == [D("1.59"), D("0.69"), 99]
    pipes = {l["specId"]: l["theoretical"] for l in r["boq"] if l["category"] == "conduit"}
    assert pipes == {"conduit.pvc.20": "14", "conduit.pvc.25": "1.8"}
    assert Counter(l["specId"] for l in r["boq"]).most_common(1)[0][1] == 1
