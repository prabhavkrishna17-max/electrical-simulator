"""Route graphs and take-off: docs/05 sections 5.2 to 5.4."""
from collections import Counter, defaultdict, deque
from decimal import Decimal
from math import isqrt

from .base import InputError, ceil, dec, metres


def segment_length(a, b):
    """5.2: sqrt(dx2 + dy2 + dz2) in mm. An exact int when the root is whole, else a Decimal."""
    square = sum((p - q) ** 2 for p, q in zip(a, b))
    root = isqrt(square)
    return root if root * root == square else Decimal(square).sqrt()


class Graph:
    """nodes: {id: (x, y, z)} in whole mm. segments: {id: (node, node)}."""

    def __init__(self, nodes, segments):
        self.nodes, self.segments = nodes, segments
        self.length, self.near = {}, defaultdict(list)
        for sid, (a, b) in segments.items():
            if a not in nodes or b not in nodes:
                raise InputError(f"Segment '{sid}' uses a node that does not exist", [sid])
            self.length[sid] = segment_length(nodes[a], nodes[b])
            self.near[a].append((b, sid))
            self.near[b].append((a, sid))
        self._up, self._looped = {}, set()
        for root in nodes:
            if root not in self._up:
                self._walk(root)

    def _walk(self, root):
        """Breadth-first tree: node -> (parent, segment, depth, root). Marks parts that contain a loop."""
        self._up[root] = (None, None, 0, root)
        queue = deque([root])
        while queue:
            n = queue.popleft()
            _, via, depth, _ = self._up[n]
            for other, sid in self.near[n]:
                if sid == via:
                    continue
                if other in self._up:
                    self._looped.add(root)
                else:
                    self._up[other] = (n, sid, depth + 1, root)
                    queue.append(other)

    def path(self, a, b):
        """Segment IDs between two nodes. Refuses to guess when the route has a loop (docs/05 5.3)."""
        if a not in self._up or b not in self._up:
            raise InputError(f"Route node '{a if a not in self._up else b}' does not exist")
        if self._up[a][3] != self._up[b][3]:
            raise InputError(f"No route joins '{a}' and '{b}'", [a, b])
        if self._up[a][3] in self._looped:
            raise InputError("The route has a loop: say which path the circuit takes", [a, b])
        left, right = [], []
        while a != b:
            if self._up[a][2] >= self._up[b][2]:
                left.append(self._up[a][1])
                a = self._up[a][0]
            else:
                right.append(self._up[b][1])
                b = self._up[b][0]
        return left + right[::-1]

    def path_length(self, *stops):
        return sum(self.length[s] for a, b in zip(stops, stops[1:]) for s in self.path(a, b))

    def joining(self, terminals):
        """Unique segments that connect all the terminals, in route order."""
        return list(dict.fromkeys(s for t in terminals[1:] for s in self.path(terminals[0], t)))

    def check_path(self, net):
        """An explicit list of segments must exist and connect all the net's terminals."""
        near = defaultdict(list)
        for s in net["segments"]:
            if s not in self.segments:
                raise InputError(f"Net '{net['id']}' uses segment '{s}', which does not exist", [net["id"]])
            a, b = self.segments[s]
            near[a].append(b)
            near[b].append(a)
        terminals = net.get("terminals") or []
        seen, todo = set(), list(terminals[:1])
        while todo:
            n = todo.pop()
            if n not in seen:
                seen.add(n)
                todo += near[n]
        if not set(terminals) <= seen:
            raise InputError(f"The path given for net '{net['id']}' does not reach all its ends", [net["id"]])


def take_off(graph, nets):
    """ELEC-QTY-01 and -03. Each net has id, sizeMm2, terminals (node IDs) and, where the route
    has a loop, segments. Adds segments, lengthMm and ends to each net (ends default to one per
    terminal) and returns {segment: Counter(size: conductors)}."""
    conductors = {s: Counter() for s in graph.segments}
    for net in nets:
        if net.get("segments"):
            net["segments"] = list(dict.fromkeys(net["segments"]))
            graph.check_path(net)
        else:
            net["segments"] = graph.joining(net["terminals"])
        net["lengthMm"] = sum(graph.length[s] for s in net["segments"])
        net.setdefault("ends", len(net.get("terminals") or ()))
        for s in net["segments"]:
            conductors[s][net["sizeMm2"]] += 1
    return conductors


def conduit_length(graph, segment_ids=None):
    """5.4: sum of unique segment lengths, in mm."""
    return sum(graph.length[s] for s in set(graph.segments if segment_ids is None else segment_ids))


def _in_line(p, q, r):
    """q lies on the straight line from p to r."""
    u, v = [b - a for a, b in zip(p, q)], [b - a for a, b in zip(q, r)]
    cross = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
    return cross == (0, 0, 0) and sum(a * b for a, b in zip(u, v)) > 0


def couplers(graph, conduits, stops, stock_m):
    """5.4: for each straight run, ceiling(length / stock length) - 1. Returns (conduit ID, count) pairs.
    conduits: [{id, group, segment, sizeMm}]. A run continues through a node only where one conduit
    goes straight on at the same size and nothing is connected; stops is a set of (group, node)."""
    parent = {c["id"]: c["id"] for c in conduits}

    def find(i):
        while parent[i] != i:
            i = parent[i]
        return i

    at = defaultdict(list)
    for c in conduits:
        for n in graph.segments[c["segment"]]:
            at[c["group"], n].append(c)
    other = lambda c, n: next(m for m in graph.segments[c["segment"]] if m != n)
    for (group, n), here in at.items():
        if len(here) == 2 and (group, n) not in stops and here[0]["sizeMm"] == here[1]["sizeMm"]:
            a, b = (graph.nodes[other(c, n)] for c in here)
            if _in_line(a, graph.nodes[n], b):
                parent[find(here[1]["id"])] = find(here[0]["id"])
    run = Counter()
    for c in conduits:
        run[find(c["id"])] += graph.length[c["segment"]]
    stock = dec(stock_m)
    counts = ((i, max(ceil(metres(mm) / stock) - 1, 0)) for i, mm in run.items())
    return [(i, n) for i, n in counts if n]
