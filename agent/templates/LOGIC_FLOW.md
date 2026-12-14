# LOGIC_FLOW — Behavior Diagrams (L3)

> L3 behavior diagrams; diagrams never replace L2 rules. Annotate nodes with CAP/FLOW IDs; generate only for multi-step, async, state-machine, or cross-domain behaviors.

## Identity

- ID: `FLOW-<DOMAIN>`
- Spec: `SPEC-<DOMAIN>`
- Status: `draft | accepted | executing | done`

## Templates

### Sequence

```mermaid
sequenceDiagram
  U->>D: Trigger (with input)
  D->>S: Read / Write
  D-->>U: Success or Reject
```

### State

```mermaid
stateDiagram-v2
  [*] --> Active
  Active --> Done: Completion condition
  Active --> Failed: Failure condition
  Failed --> Active: Compensation (bounded retries)
```

### Flow

```mermaid
flowchart TD
  Start([Trigger]) --> Check{Preconditions met?}
  Check -- No --> Reject[Error output]
  Check -- Yes --> Done([Success output])
```

## FLOW-<DOMAIN>-NNN — <Behavior>

> Each `FLOW-<DOMAIN>-NNN` represents a single independent functional behavior; a domain-entry routing diagram that merely dispatches by CAP is not a flow.
> Record data entities/tables under `Reads`/`Writes`; contracts/RPCs/events under `Calls / Events`; and S2 IDs for cross-domain calls.
> Every node must populate the `Doc Anchor` column pointing to a concrete anchor in an L2 Rule/ACC, DATA table entry, source contract, or S2 contract; missing anchors fail the H5 build.
> This file is an L3 projection only: reference L2 rules, DATA schemas, CONTRACT bodies, and S2 contract bodies—never duplicate them.
> Reference S2 only in `Cross-domain` and in step `Calls / Events` / `Doc Anchor`; the contract body lives exclusively in `sdd/contracts/S2-*.md` and must not be restated here.
> Each S2 contract has a single ID/node; multiple flows reuse that same ID rather than duplicating it per domain.
> `Cross-domain` is a machine-parsed field: allow only `none` or a single `S2-<DOMAIN>-<slug>`, with no commentary, parentheses, or multiple values (put notes in `Preconditions`).
> If `Cross-domain` specifies an S2 contract, that S2 ID must appear in at least one step's `Calls / Events` or `Doc Anchor`; otherwise the flow is not cross-domain—set `none` or add the missing step.
> `Reads`/`Writes` must name concrete DATA entities/tables (use `—` if no local domain data is touched; place RPCs/contracts in `Calls / Events`); vague phrases like "domain facts" are prohibited.
> Every CAP's `modeled / not-required` decision is tracked in `sdd/flows/COVERAGE.md`; this file contains `modeled` flows only.
> Attach each flow to exactly one `Primary module`; when a flow spans multiple modules, list the others under `Uses modules` instead of duplicating the flow.
> When a business domain has no dedicated module, use its hosting module (`serves_domains` must include this domain); the business Owner remains this domain while the implementation Owner is the module.

- Feature / CAP: `CAP-...` / `REQ-...`
- Primary module: `module-id` (must exist in `sdd/index/modules.json`—either this domain's module or a hosting module declaring `serves_domains`; the flow attaches here)
- Uses modules: `module-a`, `module-b` (`none` if unused; references only, no duplicated interfaces)
- Purpose / Trigger:
- Preconditions: (identity, permissions, data state, idempotency key)
- Cross-domain: `S2-...` (`none` if intra-domain)
- Main flow:

| # | Node | Type | Action | Reads | Writes | Calls / Events | State Change | Output | Failure | Doc Anchor |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

- Failure and recovery:

| Failure | Detection Point | Handling | Idempotency / Recovery |
| --- | --- | --- | --- |

- Side-effect boundaries: (external calls, messages, persistence; whether rollback is possible)
- Traceability: `CAP-...` / `ACC-...` / `TST-...`
