"""Optional, bounded provider wrappers. Inputs are internal fixture indexes only."""
from contextlib import redirect_stderr, redirect_stdout
from importlib.metadata import PackageNotFoundError, version
from decimal import Decimal, InvalidOperation
import io
import json
import os
import sys
from time import perf_counter

from lab import fixtures, ising


def credential(primary, alternate):
    first, alias = os.environ.get(primary), os.environ.get(alternate)
    if first and alias and first != alias:
        raise ValueError("conflicting key alias")
    return first or alias


def free_rate(value):
    try:
        return value is not None and not isinstance(value, bool) and Decimal(str(value)) == 0
    except InvalidOperation:
        return False


def mapped_circuit(matrix, qpiai=False):
    size = len(matrix["index"])
    if qpiai:
        from qpiai_quantum import Circuit
        circuit = Circuit(size, size)
    else:
        from qiskit import QuantumCircuit
        circuit = QuantumCircuit(size, size, name="lira_synthetic_qaoa")
    gamma, beta = 0.025, 0.35
    for i in range(size):
        circuit.h(i)
        if qpiai:
            circuit.rz(i, 2 * gamma * matrix["linear"][i])
        else:
            circuit.rz(2 * gamma * matrix["linear"][i], i)
    for i, j, coupling in matrix["coupling"]:
        if qpiai:
            circuit.rzz(i, j, 2 * gamma * coupling)
        else:
            circuit.rzz(2 * gamma * coupling, i, j)
    for i in range(size):
        if qpiai:
            circuit.rx(i, 2 * beta)
        else:
            circuit.rx(2 * beta, i)
        circuit.measure(i, i)
    return circuit


def qpiai_run(matrix, shots):
    if os.environ.get("ENABLE_QPIAI_LAB") != "true":
        return {"status": "NOT_CONFIGURED"}
    key = credential("QPIAI_API_KEY", "QPI_API_KEY")
    backend = os.environ.get("QPIAI_BACKEND")
    if not key or not backend:
        return {"status": "NOT_CONFIGURED"}
    if os.environ.get("LIRA_LAB_CLOUD_APPROVAL") != "SYNTHETIC_ZERO_COST":
        return {"status": "SKIPPED_NO_APPROVED_QUOTA"}
    toolkit = version("qpiai-quantum")
    if toolkit != "0.7.5":
        return {"status": "SKIPPED_SDK_VERSION", "toolkit": toolkit}
    from qpiai_quantum import QpiAIQuantumAuth
    try:
        QpiAIQuantumAuth.login(key)
        if not QpiAIQuantumAuth.verify_api_key():
            return {"status": "SKIPPED_NO_ENTITLEMENT"}
        resources = QpiAIQuantumAuth.list_compute_resources(display=False) or []
        matched = [row for row in resources if row.get("device_name") == backend]
        if len(matched) != 1:
            return {"status": "SKIPPED_NO_ENTITLEMENT"}
        if not free_rate(matched[0].get("usage_rate")):
            return {"status": "SKIPPED_NO_APPROVED_QUOTA"}
        circuit = mapped_circuit(matrix, qpiai=True)
        response = circuit.run(shots=shots, device_name=backend, timeout=55, experiment_name="LiRA synthetic lab")
        counts = response.get_counts()
        job = response.get_job_id() if hasattr(response, "get_job_id") else None
        return {"status": "COMPLETED", "toolkit": toolkit, "credits": None, "approvedRate": 0,
                "jobId": job, "counts": counts, "bitOrder": "MSB_LEFT"}
    finally:
        try:
            QpiAIQuantumAuth.logout()
        except Exception:
            pass


def ibm_run(matrix, shots, seed):
    if os.environ.get("ENABLE_IBM_LAB") != "true":
        return {"status": "NOT_CONFIGURED"}
    key = os.environ.get("IBM_QUANTUM_API_KEY")
    crn = os.environ.get("IBM_QUANTUM_INSTANCE_CRN", "")
    if not key or not crn.startswith("crn:v1:"):
        return {"status": "NOT_CONFIGURED"}
    if os.environ.get("LIRA_LAB_CLOUD_APPROVAL") != "SYNTHETIC_ZERO_COST":
        return {"status": "SKIPPED_NO_APPROVED_QUOTA"}
    toolkit = version("qiskit-ibm-runtime")
    if toolkit != "0.52.1":
        return {"status": "SKIPPED_SDK_VERSION", "toolkit": toolkit}
    from qiskit import transpile
    from qiskit_ibm_runtime import QiskitRuntimeService, SamplerV2
    service = QiskitRuntimeService(channel="ibm_quantum_platform", token=key, instance=crn, plans_preference=["open"])
    # The gate needs positive plan and remaining quota evidence from the account response.
    instance = next((row for row in service.instances() if isinstance(row, dict) and row.get("crn") == crn), None)
    remaining = instance.get("remaining_quota_seconds") if instance else None
    if not instance or str(instance.get("plan", "")).lower() != "open" or type(remaining) not in (float, int) or remaining < 60:
        return {"status": "SKIPPED_NO_APPROVED_QUOTA"}
    backend = service.least_busy(operational=True, simulator=False, min_num_qubits=len(matrix["index"]))
    sampler = SamplerV2(mode=backend, options={"max_execution_time": min(60, int(remaining))})
    job = sampler.run([transpile(mapped_circuit(matrix), backend=backend, seed_transpiler=seed)], shots=shots)
    result = job.result(timeout=55)
    metrics = job.metrics()
    return {"status": "COMPLETED", "toolkit": toolkit, "jobId": job.job_id(), "credits": None,
            "quantumSeconds": metrics.get("usage", {}).get("quantum_seconds"),
            "bitOrder": "MSB_LEFT", "counts": result[0].data.c.get_counts()}


def run(provider, matrix, shots, seed):
    if provider == "aer":
        from qiskit import transpile
        from qiskit_aer import AerSimulator
        backend = AerSimulator(method="statevector", max_parallel_threads=1)
        circuit = transpile(mapped_circuit(matrix), backend, seed_transpiler=seed)
        result = backend.run(circuit, shots=shots, seed_simulator=seed).result(timeout=25)
        return {"status": "COMPLETED", "counts": result.get_counts(), "bitOrder": "MSB_LEFT", "toolkit": version("qiskit-aer"),
                "queueMs": 0, "credits": 0}
    if provider == "qpiai":
        return qpiai_run(matrix, shots)
    if provider == "ibm":
        return ibm_run(matrix, shots, seed)
    raise ValueError("unknown provider")


if __name__ == "__main__":
    provider, fixture, count = sys.argv[1:]
    seed, shots = int(fixture), int(count)
    if not 0 <= seed <= 9 or not 16 <= shots <= 1024:
        raise SystemExit(2)
    started = perf_counter()
    try:
        with redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            response = run(provider, ising(list(fixtures())[seed]), shots, seed)
    except (ModuleNotFoundError, PackageNotFoundError):
        response = {"status": "NOT_CONFIGURED"}
    except TimeoutError:
        response = {"status": "TIMEOUT"}
    except ValueError:
        response = {"status": "INVALID_CONFIGURATION"}
    except Exception:
        response = {"status": "UNAVAILABLE"}
    print(json.dumps({"provider": provider, "shots": shots, "depth": 1, "seed": seed,
                      "queueMs": None, "credits": None, "latencyMs": round((perf_counter() - started) * 1000, 3), **response}))

