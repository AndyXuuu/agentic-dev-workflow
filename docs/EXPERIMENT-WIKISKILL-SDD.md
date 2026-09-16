# Experimental Plan: WikiSkill-Inspired SDD Workflow Learning

Status: proposed; planning only; no implementation authorized by this document.

Owner: global workflow maintainer (this repository)

Scope: the independent `agentic-dev-workflow` repository and its Agent/SDD workflow.
Child projects and their runtime behavior are out of scope.

This is a non-normative experiment plan. It must not be read as a change to `AGENTS.md`, a
Skill, a profile, a TOML file, or a project contract.

## Objective

Determine whether a small, persistent evidence layer can reduce Agent workflow overhead and
repeated mistakes while preserving the current tiered SDD behavior:

- L0 / Local for implementation-only work;
- S1 / Slice for one independently observable outcome; and
- S2 / Boundary for cross-Owner or material public, data, security, recovery, external-effect,
  release, or model-boundary work.

The experiment is intended to improve the current independent flow, not to recreate the old SDD
document set or introduce a compatibility path.

## Research questions and hypotheses

| ID | Question / hypothesis | Observable signal |
| --- | --- | --- |
| H1 | A persistent record of raw execution evidence and recurring patterns reduces repeated reads, retries, and coordination overhead. | Lower median overhead ratio and fewer repeated reads per comparable task. |
| H2 | Keeping learned patterns separate from normative rules allows learning without destabilizing the active workflow. | Candidate patterns can be rejected or retired without changing acceptance behavior. |
| H3 | A light, evidence-based gate is sufficient for workflow hints; stricter gates add delay without improving safety for this experiment. | At least two independent observations are enough to trial a hint, while promotion still requires observable non-regression. |
| H4 | Model/role differences can dominate workflow timing. | Comparisons with recorded effective model, reasoning effort, and profile are more stable than unstratified comparisons. |

## Experimental design

### Phase A — Current-flow baseline

Observe the current repository workflow without changing prompts, Skills, profiles, routing, or
contracts. Collect a minimum of six eligible sessions, preferably covering at least two L0, two
S1, and two S2-shaped tasks. If a tier does not naturally occur, record it as unavailable rather
than manufacturing a task.

The baseline is directional, not publication-grade statistical evidence. Extend by three sessions
only when the first comparison is dominated by a clear model, task-size, or owner mismatch.

### Phase B — Shadow knowledge layer

For the next comparable sessions, record:

1. immutable session facts and execution traces;
2. a short pattern card for a repeated failure, recovery, or successful shortcut; and
3. the evidence supporting the card.

The Agent receives no new rule or Skill in this phase. The record is observational only, so any
effect is attributable to measurement overhead rather than workflow behavior.

### Phase C — Manual micro-pilot

Select at most one candidate pattern card that has appeared in two independent sessions. Apply it
manually at intake or at the relevant workflow boundary for a matched set of up to six sessions.
Do not edit a canonical rule or Skill. Match or stratify by:

- SDD tier and task shape;
- effective model, reasoning effort, and profile;
- estimated task size and number of Owners; and
- whether the task has a public/data/security/recovery boundary.

If matching is not possible, report the comparison as low-confidence rather than normalizing the
data after the fact.

### Phase D — Decision review

Produce one experiment memo with the measurements, candidate cards, confounders, and a decision:

- **adopt for a later implementation proposal**;
- **revise and run another pilot**; or
- **reject/retire the candidate**.

No decision in this phase changes the active global workflow. A later implementation would require
its own selected contract and verification.

## Measurement record

Record one row per session, using only evidence available from the session, terminal, Git state, or
existing runtime logs:

| Field | Meaning |
| --- | --- |
| `session_id` | Stable local identifier with no secret or prompt content. |
| `tier` | L0, S1, or S2; include the routing reason. |
| `task_shape` | Short, non-sensitive classification of the requested outcome. |
| `model`, `reasoning_effort`, `profile` | Effective values, not just requested values. |
| `start`, `end` | Evidence-backed wall-clock interval and timezone. |
| `productive_time` | Time on the critical path toward the observable outcome. |
| `coordination_time` | Delegation, handoff, or orchestration time. |
| `wait_time` | Explicit waits, blocked prerequisites, or environment delays. |
| `tool_calls`, `turns`, `retries` | Counts supported by the available transcript/runtime evidence. |
| `repeated_reads` | Reads that did not add new evidence or change the route. |
| `over_execution` | Work outside the smallest expected path. |
| `scope_change` | Any escalation or change in the accepted contract. |
| `acceptance` | Pass/fail and the evidence for the stated outcome. |
| `safety_boundary` | Whether an S2 trigger, security rule, recovery path, or public contract was missed. |
| `intervention` | Structured value; evidence waits remain `{"type":"none","status":"not-needed"}`. |

Primary metrics:

- median wall-clock and critical-path time by tier;
- overhead ratio: `(coordination + wait + repeated-read time) / wall-clock`;
- repeated reads, retries, and tool calls per completed outcome; and
- acceptance pass rate and S2-trigger miss rate.

Secondary metrics include contract/document count, unnecessary escalations, user re-prompts, and
measurement effort itself. If timestamps or wait boundaries are missing, report the confidence
limit instead of estimating silently.

## Pattern-card format

Pattern cards are experimental evidence, not Skills:

```text
id: EXP-PATTERN-<stable-id>
trigger: observable condition that selects the pattern
observed_evidence: session IDs and concise evidence references
smallest_hint: one behavior-preserving action
non_goals: what the hint must not change
counterexample: a case where the hint should not apply
expiry: review date or invalidating condition
status: candidate | trial | retired
```

The card must not contain secrets, project-specific business rules, or an instruction that bypasses
an S2 boundary. A card is not eligible for the micro-pilot when it has only one anecdotal source.

## Lightweight gate

Trial a candidate only when it has two independent observations and a clear trigger. Recommend a
later implementation proposal only when all of the following hold:

1. the pilot improves the median critical-path time by at least 15% **or** lowers the overhead
   ratio by at least 20% for the matched set;
2. the stated acceptance outcome has no regression;
3. no S2 trigger, security/recovery boundary, or public/persistent contract is missed;
4. repeated reads and retries do not increase by more than 10%; and
5. the result is not explained solely by a model, profile, or task-size difference.

These thresholds are decision aids, not a claim of statistical significance. A small sample must
be labeled directional.

## Stop and recovery conditions

Stop the candidate trial immediately if any of the following occurs:

- an acceptance failure attributable to the candidate;
- an S2 boundary, permission, security, data, migration, external-effect, or recovery miss;
- two sessions show at least a 20% increase in wall-clock or overhead ratio;
- the candidate causes a model-specific workaround to be treated as a general rule; or
- measurement overhead becomes larger than the observed benefit.

Recovery is deletion/retirement of the candidate card and exclusion of its sessions from the pilot
comparison. Because the experiment does not change canonical files, no code or configuration
rollback is required.

## Expected outputs and acceptance

The plan is complete when the later experiment can produce:

1. a baseline and pilot measurement table with evidence links;
2. no more than three to five candidate pattern cards;
3. a short confounder and telemetry-gap note; and
4. one adopt/revise/reject decision with explicit acceptance and safety evidence.

The plan itself passes review when it keeps the current workflow unchanged, excludes child projects,
records effective model/role data, separates learned evidence from normative rules, and defines a
reversible gate.

## References

- [WikiSkill paper, arXiv:2608.27454](https://arxiv.org/abs/2608.27454) — Raw Layer, persistent Wiki
  Layer, Skill Layer, and validation gate.
- [Google Research author page: Cyrus Rashtchian](https://research.google/people/cyrusrashtchian/)
- [Google Research author page: Da-Cheng Juan](https://research.google/people/dachengjuan/)
- [Community implementation](https://github.com/ashutoshsinghpr7/wikiskill) — implementation
  reference only, not the normative source for this repository.
