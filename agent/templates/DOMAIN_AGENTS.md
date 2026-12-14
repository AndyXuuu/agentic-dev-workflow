# <domain name>

Document only **differences specific to this domain**. Do not duplicate global rules (`~/.dsh/AGENTS.md` is already loaded).

## Ownership

- Owner: `<person/team>`
- Directory: `<path>` (directory containing this file; edits are restricted here)
- Spec: `<docs/contracts/S1-...md>` (write `TBD` if none yet)
- Verification: `<single minimal command>`

## Domain Facts

- Stack / Framework: `<concrete facts not covered by global rules>`
- Key Entrypoints: `<files or commands>`
- Data / Storage: `<tables, caches, queues owned by this domain>`
- External Dependencies: `<other services called>` (cross-domain calls must go through contracts; never read another domain's implementation directly)

## Boundaries

- Editable: `<everything within this directory>`
- Read-only / Off-limits: `<sibling domain directories, list of shared files>`
- Modifying shared files: stop, escalate to the Lead session to author an S2 spec, and let the designated single executor apply the change

## Verification

```bash
<minimal verification command for this domain>
```

## Context Discipline

- Read only this directory and relevant spec files; request cross-domain context from the Lead session instead of browsing other domains.
- Return only the handoff block + `git diff --name-only`; do not paste large code blocks or raw logs.
