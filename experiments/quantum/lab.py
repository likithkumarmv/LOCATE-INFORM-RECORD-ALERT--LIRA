"""Synthetic scheduling experiment. The API never imports this module."""
import argparse
from dataclasses import dataclass
from hashlib import sha256
from itertools import combinations, product
import json
from pathlib import Path
from random import Random
import subprocess
import sys
from time import perf_counter


@dataclass(frozen=True)
class Option:
    id: str
    task: str
    slot: int
    weight: int


REFERENCE = (Option("A0", "A", 0, 8), Option("A1", "A", 1, 6),
             Option("B0", "B", 0, 7), Option("B1", "B", 1, 5))


def fixtures():
    yield REFERENCE
    for seed in range(1, 10):
        rng = Random(seed)
        slots, tasks = [(2, 2), (2, 3), (3, 3), (3, 4)][seed % 4]
        yield tuple(Option(f"{chr(65+i)}{j}", chr(65+i), j, rng.randint(1, 24))
                    for i in range(tasks) for j in range(slots))


def formulation(options):
    if not 4 <= len(options) <= 12 or len({option.id for option in options}) != len(options):
        raise ValueError("expected 4–12 unique options")
    if any(type(option.weight) is not int or not 1 <= option.weight <= 100 for option in options):
        raise ValueError("invalid utility")
    order = tuple(sorted(options, key=lambda option: option.id))
    edges = tuple((i, j) for i, j in combinations(range(len(order)), 2)
                  if order[i].task == order[j].task or order[i].slot == order[j].slot)
    return order, edges, 1 + sum(option.weight for option in order)


def score(order, edges, penalty, bits):
    if len(bits) != len(order) or any(bit not in (0, 1) for bit in bits):
        raise ValueError("invalid bitstring")
    violations = sum(bits[i] * bits[j] for i, j in edges)
    value = sum(option.weight * bit for option, bit in zip(order, bits))
    selected = tuple(option.id for option, bit in zip(order, bits) if bit)
    return value, violations == 0, selected, -value + penalty * violations


def exact(options):
    start = perf_counter()
    order, edges, penalty = formulation(options)
    scores = [score(order, edges, penalty, bits) for bits in product((0, 1), repeat=len(order))]
    feasible = sorted((entry for entry in scores if entry[1]), key=lambda entry: (-entry[0], entry[2]))
    value, _, selected, energy = feasible[0]
    assert energy == min(entry[3] for entry in scores)
    return {"value": value, "objective": energy, "selected": selected, "penalty": penalty,
            "optima": sum(entry[0] == value for entry in feasible), "assignments": len(scores),
            "latencyMs": round((perf_counter() - start) * 1000, 3)}


def ising(options):
    order, edges, penalty = formulation(options)
    linear = [option.weight / 2 for option in order]
    offset = -sum(option.weight for option in order) / 2 + len(edges) * penalty / 4
    coupling = []
    for i, j in edges:
        linear[i] -= penalty / 4
        linear[j] -= penalty / 4
        coupling.append((i, j, penalty / 4))
    return {"index": [option.id for option in order], "offset": offset, "linear": linear, "coupling": coupling}


def evaluate_samples(options, counts, exact_value, ordering="MSB_LEFT"):
    order, edges, penalty = formulation(options)
    if ordering not in ("MSB_LEFT", "LSB_LEFT"):
        raise ValueError("ambiguous bit ordering")
    best, accepted, total, invalid = None, 0, 0, 0
    for raw, count in counts.items():
        if type(count) is not int or count <= 0:
            raise ValueError("invalid sample count")
        total += count
        if not isinstance(raw, str) or len(raw) != len(order) or any(bit not in "01" for bit in raw):
            invalid += count
            continue
        bits = tuple(int(bit) for bit in (raw[::-1] if ordering == "MSB_LEFT" else raw))
        value, feasible, selected, _ = score(order, edges, penalty, bits)
        if feasible:
            accepted += count
            if best is None or (-value, selected) < (-best[0], best[1]):
                best = (value, selected)
    return {"feasibleFraction": accepted / total if total else 0, "invalidSamples": invalid,
            "best": best, "objectiveGap": exact_value - best[0] if best else None, "observedShots": total}


def benchmark(provider="cpu", shots=256):
    result = []
    for seed, options in enumerate(fixtures()):
        baseline = exact(options)
        matrix = ising(options)
        record = {"fixture": f"synthetic-{seed:02}", "seed": seed, "baseline": baseline, "ising": matrix,
                  "matrixHash": sha256(json.dumps(matrix, sort_keys=True, separators=(",", ":")).encode()).hexdigest()}
        if provider != "cpu" and (provider == "aer" or seed == 0):
            try:
                completed = subprocess.run([sys.executable, str(Path(__file__).with_name("providers.py")), provider,
                                            str(seed), str(shots)], capture_output=True, text=True, timeout=85, check=False)
                run = json.loads(completed.stdout) if completed.returncode == 0 else {"status": "UNAVAILABLE"}
            except subprocess.TimeoutExpired:
                run = {"status": "TIMEOUT"}
            except (OSError, ValueError):
                run = {"status": "UNAVAILABLE"}
            if "counts" in run:
                run.update(evaluate_samples(options, run.pop("counts"), baseline["value"], run["bitOrder"]))
            record["provider"] = run
        result.append(record)
    return {"data": "SYNTHETIC_ONLY", "purpose": "EXPLORATION", "provider": provider, "fixtures": result}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--provider", choices=["cpu", "aer", "qpiai", "ibm"], default="cpu")
    parser.add_argument("--shots", type=int, choices=range(16, 1025), default=256, metavar="16..1024")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    report = benchmark(args.provider, args.shots)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"data": report["data"], "purpose": report["purpose"], "fixtures": len(report["fixtures"]),
                      "reference": report["fixtures"][0]["baseline"],
                      "providerStatus": [row["provider"]["status"] for row in report["fixtures"] if "provider" in row]}))

