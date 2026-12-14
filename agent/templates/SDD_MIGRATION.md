# SDD v0.5 Legacy Migration Checklist (Project Execution)

> Migrates an existing `sdd/` directory (legacy layout and index schemas) to v0.5: slice directories, unified indexes, traceability, and leveled evidence.
> Principle: during migration, mark the legacy structure `frozen` (read-only), prohibit dual-source edits, enforce gates solely against the new structure, and never create new legacy-layout artifacts.

## 0 Pre-flight Check

```bash
node agent/bin/validate-sdd.mjs --all sdd                     # Record the failure list; index schemas must be migrated in one pass
```

- [ ] Categorize failures: index schema / layout (`domains/` vs `slices/`) / contract sections / traceability / evidence format.
- [ ] Confirm the single source of truth for behavior: identify which spec is authoritative prior to migration (never reverse-engineer behavior from code).

## 1 Indexes (`index`)

- [ ] `domains.json`: every entry includes `id/label/owner/role/status/purpose`, with `role` in `business-domain|supporting-baseline|supporting-capability` and `status` in `current|draft`.
- [ ] `modules.json`: same fields plus `paths/source_contracts/projection_contracts/depends_on`; each path belongs to at most one module, and the dependency graph is acyclic.
- [ ] Complete index schema migration in a single pass; the validator provides no legacy-schema fallback.

## 2 Spec Layout

- [ ] Active S1 slices: `sdd/slices/<S1-id>/{spec,oracle,test}.md`, where ID matches the directory name and slice-level ACC/TST numbers start at >= 100.
- [ ] Domain specs: `sdd/specs/<domain>/spec.md` (bidirectional consistency between Rules table and Acceptance table ACCs).
- [ ] S2 contracts: `sdd/contracts/S2-<slug>.md`, containing cross-domain deltas only, with every referenced ACC defined inside `sdd/`.
- [ ] Delivery ledgers: `sdd/delivery/<domain>.md`; never place ledgers inside slice directories.

## 3 Traceability and Evidence

- [ ] `sdd/traceability.json`: unbroken `REQ -> CAP -> ACC -> TST -> Evidence` chain (degrading to `REQ -> ACC -> TST` when `cap: none`), with zero orphans or broken links.
- [ ] Honest evidence levels: `automated` (command + exit code + TST) / `manual` (executor / timestamp / observable output / reviewer) / `unverified` (cannot close as `done`).

## 4 Cutover and Acceptance

- [ ] Mark legacy artifacts `frozen`/`superseded` and stop modifying them; make the new layout the sole gate target.
- [ ] Run `node agent/bin/validate-sdd.mjs --all sdd` once for migration acceptance and record its output; after migration, rely on independent verification after spec/requirement changes rather than running the validator on every routine `verify`.
- [ ] Replay one delivered slice end-to-end: trace from REQ to evidence and confirm commands are reproducible.
- [ ] Close the migration issue and record any remaining gaps with their Owners.
