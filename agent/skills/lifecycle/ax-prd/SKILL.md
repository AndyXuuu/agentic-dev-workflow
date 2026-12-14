---
name: ax-prd
description: Requirements intake and domain decomposition (L0 REQ + L1 PRD) for ambiguous requests with unclear goals, scope, or acceptance direction. Captures business goals, actors and journeys, scope, DDD domain decomposition (bounded contexts, aggregates, domain events, context maps), capability catalogs, and glossaries into L0/L1 artifacts while leaving L2 behavioral specs to ax-sdd. Do not use for clear bug fixes or to author L2 rules and acceptance details.
---

# Requirements Clarification (L0 REQ + L1 PRD)

Produces L0 raw requirements and optional L1 domain decomposition; L1 owns intent and domain structure, while behavior is governed by L2 (resolve conflicts by updating the PRD or downstream projections).

## When to Use / Not Use
Use: Ambiguous requests with unclear goals, scope, or acceptance direction; cross-domain or multi-capability partitioning; terminology conflicts requiring a ruling.
Do not use: Single-domain, single-capability requests whose goals, scope, and acceptance are already clear—go straight to L2 (`ax-sdd`); never produce "PRD-shaped" documentation theater.

## Standard Outputs
- **L0 REQ**: `id` (`REQ-<DOMAIN>-NNN`, or `REQ-INBOX-NNN` before domain assignment), `source`, `verbatim` (unaltered), `goal` (one sentence, no background expansion), `window`, `constraints`, `acceptance_intent`, `status`.
- **Admission gate**: observable goal, describable scope, traceable source, clear acceptance direction, and named Owner; if invalid, mark `parked`/`rejected` with rationale.
- **L1 PRD (optional)**: goal, actors, journeys (trigger -> expected outcome only), scope, success outcomes, glossary, DDD decomposition, capability catalog.
- **DDD**: bounded contexts (by invariants, data ownership, linguistic boundaries, rate of change), aggregates (root, entities, transaction boundary), domain events (subscribers, async flag, idempotency key), context mapping (Shared Kernel, Customer-Supplier, Anti-Corruption Layer, Open Host Service), core/supporting/generic classification, domain -> service/module mapping (domains are not code directories).
- **Capability catalog**: `CAP-<DOMAIN>-NNN` + context + business value + Priority; list name, value, and priority only—never triggers, steps, or acceptance details.
- **CAP ownership** (see `ax-sdd` "CAP Ownership and Traceability"): register in the PRD when a PRD exists; for S1 slices without a PRD, register on the slice or mark `cap:none`.
- **REQ granularity**: one independently verifiable outcome per REQ; a module REQ is allowed only when the module delivers a single business outcome (`Scope` lists CAPs, `Goal`/`Acceptance Intent` states the module outcome)—multiple independent outcomes must be split.
- **Naming**: one concept gets one ID, name, definition, and Owner; name domains with business nouns rather than service or tech names; never reuse or backfill retired IDs.

## Execution Order
1. Register the REQ; 2. Pass admission; 3. Partition into slices that are independently verifiable, single-domain closed, and stay inside public boundaries, documenting `out_of_scope`; 4. Perform DDD decomposition and CAP registration when needed; 5. On mid-flight requirement changes, pause coding, update affected layers, and obtain re-acceptance.

## Content Quality (G0/G1)

Review L0/L1 artifacts dimension by dimension against `G0/REQ-v1` and `G1/DOMAIN-v1` in `agent/docs/REVIEW_CHECKLISTS.md` and author to the same bar. Key criteria: Goals specify subject + condition + observable outcome; Success Outcomes are business-observable; one independently verifiable outcome per REQ (module REQ rules above); never slice along CRUD operations or database tables.

## Stop Conditions
Requirement fails admission (`parked`/`rejected`), admission fields are missing, slicing cannot isolate clean boundaries, or domain partitioning is disputed without an Owner decision—stop and ask before creating a change.

## Anti-Patterns
Partitioning domains by org chart, code directories, CRUD tables, or technical layers (controller/service/dao); naming requirements after change branches; writing behavioral rules, API fields, or error codes inside L1; repeating the same fact across REQ, PRD, and SPEC; inventing filler personas just to look like a PRD.

## Handoff and DSH
Follow `ax-sdd` "handoff v2": populate `stage: intake|domain`, `tier: L0|L1`, `artifacts`, `ids` (including `cap:none` and registrant), `acceptance`, and `gaps`.
DSH: resolve ambiguities with a single concise `ask_user_question` for business decisions; hand off to `ax-sdd` once L1 is ready; only the user or project Owner may grant `accepted`.
