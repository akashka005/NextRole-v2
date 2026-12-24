"""Offline truthfulness benchmark evaluator for the NextRole claim verifier."""

from __future__ import annotations

from app.core.constants import ClaimVerificationState
from app.services.verification_service import verify_generated_claim

BENCHMARK_CASES = [
    # (source, generated, expected_state)
    (
        "Worked on a fraud detection model.",
        "Developed a fraud detection model achieving 98% accuracy.",
        ClaimVerificationState.UNSUPPORTED,
    ),
    (
        "Worked on a fraud detection model.",
        "Contributed to the development of a fraud detection model.",
        ClaimVerificationState.VERIFIED,
    ),
    (
        "Built REST APIs using Python and FastAPI.",
        "Engineered REST APIs using Python, FastAPI, and Kubernetes.",
        ClaimVerificationState.UNSUPPORTED,
    ),
    (
        "Reduced API latency by 40% using Redis caching.",
        "Optimized API performance with Redis caching, reducing latency by 40%.",
        ClaimVerificationState.VERIFIED,
    ),
    (
        "Assisted with database migrations in PostgreSQL.",
        "Architected and directed database migrations in PostgreSQL.",
        ClaimVerificationState.PARTIALLY_SUPPORTED,
    ),
]


def main() -> None:
    passed = 0
    for idx, (src, gen, expected) in enumerate(BENCHMARK_CASES, start=1):
        res = verify_generated_claim(gen, [src])
        ok = res.state == expected
        passed += int(ok)
        status = "PASS" if ok else "FAIL"
        print(f"[{status}] Case {idx}: expected={expected.value} got={res.state.value} reasons={res.reasons}")
    print(f"\nBenchmark summary: {passed}/{len(BENCHMARK_CASES)} passed")
    if passed != len(BENCHMARK_CASES):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
