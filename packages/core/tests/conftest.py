import copy
import json
from pathlib import Path

import pytest

DATA = Path(__file__).resolve().parents[3] / "data"
LOADED = {k: json.loads((DATA / f).read_text(encoding="utf-8")) for k, f in {
    "params": "parameters/electrical-v1.json", "catalogue": "catalogue/electrical-v1.json", "house": "samples/2bhk.json"}.items()}


@pytest.fixture
def params():
    return copy.deepcopy(LOADED["params"])


@pytest.fixture
def catalogue():
    return copy.deepcopy(LOADED["catalogue"])


@pytest.fixture
def house():
    return copy.deepcopy(LOADED["house"])


@pytest.fixture
def run(params, catalogue):
    from gharsim_core import compute
    return lambda design, settings=None, prices=None: compute(design, params, catalogue, settings, prices)
