---
name: ax-structure-review
description: Code structure review covering responsibility boundaries, layering, dependency direction, duplicated logic, abstraction quality, AI local reasoning, file and method size, and state/side-effect ownership across projects, modules, PRs, or refactors, producing file-backed, prioritized minimal recommendations. Use when asked for structural reviews, god-file remediation, module-split evaluations, coupling analysis, OOP design reviews, or maintainability audits.
---

# Code Structure Reviewer

Review structure only; do not modify code unless the user explicitly asks for fixes.

## Workflow

1. Read the applicable `AGENTS.md`, project manifest, entry points, directory layout, and test layout.
2. Clarify review scope: for PR/change reviews, inspect the diff and its direct dependencies first; for project-wide reviews, build a module map first.
3. Search for existing owners, analogous implementations, shared components, and dependency edges—never infer responsibilities from directory names alone.
4. Gather pinpoint evidence across the checks below, reporting only findings that affect correctness, scaling cost, or maintainability.
5. Output severity-ordered findings and minimal remediation steps, distinguishing facts, inferences, and unverified items.

## Checks

- **Boundaries and layering**: Are API, domain/business, persistence, UI, and infrastructure responsibilities cleanly separated? Do dependencies point inward toward stable layers?
- **Single responsibility and size**: Apply global and applicable domain/project size triggers; classify handwritten, generated, vendor, migration, schema, static data, fixture, and declarative code first, then check whether oversized units mix responsibilities. Line count alone is not a defect.
- **Legacy debt remediation**: Verify that closable criteria (scope baseline, rubric, evidence, non-regression gate) are formally registered; stating direction, listing files, or merely shrinking line counts does not count as done (see `ax-backend` `references/ddd-oop-quality.md` §7).
- **Duplication and ownership**: Are business rules, validation, mapping, authorization, or external calls duplicated or placed in the wrong layer?
- **Abstraction quality**: Do interfaces sit at genuine boundaries? Are there pointless single-implementation interfaces, overly deep inheritance hierarchies, or coupling better solved via composition?
- **Dependency control**: Are third-party SDKs isolated? Are there circular dependencies, cross-layer bypasses, or implicit global dependencies?
- **State and side effects**: Are ownership, lifecycle, and failure boundaries explicit for transactions, concurrency, caching, events, and external I/O?
- **Testability**: Can business rules be verified independently? Do test locations align with module ownership?
- **Documentation coverage**: Do 100% of exported APIs, cross-package/cross-module methods, interfaces, core domain methods, and functions with side effects, concurrency, permissions, external I/O, or implicit contracts (whether exported or not) have non-empty doc comments explaining purpose, inputs, returns, failures, and side effects? Do classes/interfaces document responsibilities and invariants? Single-file private pure helpers are exempt (comment only non-obvious edge cases or "Why"; never write name-restating boilerplate). Large undocumented classes or boundary method clusters are a structural maintainability defect; overall Code Graph `documented X/Y` is informational only, and assessment is anchored on boundary and high-risk method coverage.
- **AI local reasoning**: Does each behavior have a single searchable Owner? Are contracts and dependencies explicit? Does a localized change require loading large amounts of unrelated files, tracing deep forwarding/inheritance chains, or guessing hidden side effects? Is fast executable verification available?

## Size Trigger Thresholds (Triggers Review Only, Not Splitting)

| Code Archetype | Review Threshold |
| --- | --- |
| Backend handler/controller, use case/service, domain, repository/adapter | > 300 lines |
| Routing and dependency wiring | > 400 lines |
| Frontend Component / Hook / Store / Feature module | > 300 lines |
| Page composition, single-file component, HTML/template | > 500 lines |
| Other handwritten single file | > 500 lines |

Count handwritten code only: exclude generated code, third-party vendor code, migrations, schemas, static mappings, and fixtures. Exceeding a threshold triggers a structural review—it is **not a justification to split**. Splitting is governed by the OOP responsibility criteria in the next section. Project rules may tighten thresholds, never relax them.

## Splitting Rules (Splitting Is an Outcome of OOP Design, Not a Substitute)

Splitting is never the goal; it is the outcome of **partitioning units by OOP responsibility**: one class/module = one reason to change (Single Responsibility) + guarding its own invariants + minimal external interface. Success is measured by "clearer responsibilities, real reuse, and cleaner dependency direction"—not "smaller files." If two split files still must be read together, call back and forth, or coordinate through shared mutable state, you merely shredded a large file; **do not split**, merge them back.

**Valid reasons to split** (must satisfy at least one and name the beneficiary):

1. **Locality of change**: Modifying one behavior requires opening fewer files and reading fewer unrelated lines.
2. **Dependency direction**: Extracting external SDK/I/O/framework adapters so dependencies point inward toward stable core layers.
3. **Independent boundary**: A genuine Owner, transaction boundary, test boundary, or deployment boundary exists.
4. **State and side effects**: Lifecycle and failure boundaries can be reasoned about independently.

Exceeding a line-count threshold only enters structural review; it never justifies a split on its own.

**OOP splitting criteria** (every extracted unit must satisfy):

- **Single responsibility**: Exactly one reason to change; two halves of the same responsibility should not be scattered across two files.
- **Encapsulation**: Internal state and implementation stay hidden behind a minimal interface; no exported mutable collections or cross-module setters.
- **Real reuse point**: At least two callers, or isolates a real axis of change (external SDK, strategy, swappable implementation); extracting for a single caller yields no reuse benefit (do not extract before the rule of three).
- **Unidirectional dependencies**: Outer layers depend on inner layers/abstractions, introducing no cycles or bidirectional calls; no dependency passing via global singletons or implicit ambient context.
- **Composition over inheritance**: Cut along axes of variation (strategy/polymorphism), replacing type switches with composition rather than slicing halfway through a line count.
- **Invariant ownership**: Each unit enforces its own invariants instead of relying on callers to validate after the fact.

**Forbidden splits**: Splitting evenly by line count (500 -> 250 + 250); pure pass-through/forwarding wrappers; one-interface-per-implementation boilerplate; moving code without fixing dependencies (split modules still call each other and must be read together); barrel/re-export files that preserve underlying coupling; scattering state and side effects across files to create implicit coupling; chopping a 500-line service into five `xxxHelper` files chained together over a shared god context.

**Split acceptance (evidence required)**:

- Behavioral equivalence: the same test suite passes before and after the split.
- Dependencies: zero new cycles, and cross-module edges do not increase (ideally decrease).
- Locality: "files opened / unrelated lines read" for a representative edit decreases (verified via SEG / Code Graph or before/after measurements).
- Whenever file count increases, report at least one of the benefits above; if none can be demonstrated, revert and do not merge.

**Granularity**: One file = one independently understandable responsibility + one reason to change. Set no target line count and no line-count floor; the test is "when reading this file, must you also read its sibling files to understand it?"

**Legacy god files**: Freeze the baseline first (ban unrelated growth) + add behavioral characterization tests, then extract one genuine boundary at a time; never rewrite the whole file at once, and never mix structural splitting with behavioral changes in the same edit.

## Evidence Rules

- Prefer `rg` / `rg --files` for searching; base size judgments on actual line counts, never impressions.
- Every finding must cite concrete files, compact line ranges, and the exact responsibility, call, dependency, state, or verification issue—never report merely "exceeds N lines."
- Do not flag personal style preferences, pure formatting, or speculative future extensibility as issues.
- Never recommend abstractions merely to fit a pattern; default to the minimal viable refactor.
- For legacy god files, prefer establishing a baseline, blocking unrelated growth, adding behavioral tests, and extracting genuine boundaries incrementally; avoid big-bang rewrites without compelling verification and migration justification.
- Flag any change touching compatibility layers, APIs, data models, permissions, or workflows as requiring user confirmation.

## Output

Lead with an overall verdict, then list findings:

1. `[P0-P3] Title`
2. Evidence: file paths, line numbers, and structural relationships
3. Impact: current risk or maintenance cost
4. Recommendation: minimal adjustment and tests to update

Conclude with:

- Well-structured areas
- Unverified items and remaining risks
- Recommended verification commands

If there are no substantive issues, state clearly: "No structural issues requiring changes were found"—never invent findings.
