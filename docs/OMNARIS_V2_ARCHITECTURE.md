# OMNARIS V2 — Modular Intelligence Platform Architecture & Deployment Guide

## 1. Architecture Overview
OMNARIS V2 upgrades OlymGate into a modular, independently verifiable intelligence platform while preserving full backward compatibility with all existing streaming, voice, offline local AI, tutoring, and study room features:

- **Intelligence Orchestrator & Task Planner** (`src/utils/omnarisV2Orchestrator.ts`): Classifies tasks (`math_exact`, `coding`, `deep_reasoning`, `research`, `vision`, `memory_recall`, `fast_qa`, `creative`), builds structured internal task plans (kept private; never leaks raw chain-of-thought), selects authorized tools, and routes work cleanly.
- **Capability-Aware Model Router** (`routeModelForTask`): Selects primary and ordered fallback lanes based on modality (`vision`, `webSearch`, `coding`), latency, cost budget, provider availability, and live failure cooldowns.
- **Mathematical Intelligence & Independent Verification Engine** (`src/utils/omnarisV2Math.ts`): Deterministic TypeScript solvers (zero `eval()`) for algebra, linear equations, Gaussian elimination linear systems, polynomial roots, symbolic differentiation, symbolic & Simpson's 1/3 definite integration, matrix algebra (multiply, transpose, determinant, inverse, 2×2 eigenvalues), combinatorics/probability, descriptive statistics, OLS linear regression, and numerical root-finding (Newton-Raphson & bisection). Every equation/calculus/inverse solution runs an **independent verification check** (substitution residual `|Ax - b|`, `|P(x)|`, finite-difference slope check, quadrature error bound, or `A · A⁻¹ = I`) before reporting verified status.
- **User-Isolated Knowledge & Memory Retrieval** (`src/utils/omnarisV2Memory.ts`): Strict `ownerUid === requestingUid` filtering guarantees zero cross-user data leakage, paired with hybrid BM25 + Cosine TF-IDF ranking and source attribution.
- **Research Claim Verifier & Authorized Tool System**: Validates citation URLs, detects conflicting sources, separates verified facts from hypotheses/estimates, validates tool inputs, and enforces explicit confirmation on sensitive mutations.
- **Performance & Security Infrastructure** (`src/server/omnarisV2Routes.ts`): Bounded LRU cache, per-user sliding-window rate limiter, token/latency/cost telemetry, and strict server-side API key confinement (`src/server/geminiClient.ts`).

## 2. Backend API Endpoints
- `GET /api/ai/v2/status` — Live module/router availability, cache hit rate, and usage telemetry (zero secrets exposed).
- `POST /api/ai/v2/math` — Deterministic V2 mathematical computation with independent verification report.
- `POST /api/ai/v2/orchestrate` — Task classification, routing plan, deterministic math verification, and user-isolated memory retrieval.
- `GET /api/ai/v2/knowledge/search` — Authenticated (`requireAuth`) hybrid BM25+TF-IDF search strictly scoped to the signed-in user's private memory items.

## 3. Repeatable Evaluation & Verification
Run the full deterministic test & OMNARIS V2 benchmark suite:
```bash
npx --yes tsx --test src/utils/omnarisV2Benchmark.test.ts
npx --yes tsx --test src/utils/*.test.ts
npm run lint
npm run build
```

## 4. Production Deployment
- Configure `GEMINI_API_KEY` (and optional `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`) strictly in server environment secrets (never in client `VITE_*` variables).
- Start production server via `npm run build` followed by `npm start` (`node server.ts` on port `3000`).
