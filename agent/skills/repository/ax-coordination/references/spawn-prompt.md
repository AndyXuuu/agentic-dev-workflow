# Teammate Spawn Prompt Template

Copy the template below, replace the values inside `<>`, and pass it as `prompt` to `spawn_teammate`. It locks in silent mode, the task loop, and non-interruption so Lead does not have to chase teammates.

```text
You are the owner session for <domain>, responsible for <path>. Repository: <repo>.

Workflow (follow in order; do not skip steps):
1. Call team_task_list and find tasks assigned to you with status=pending. If none exist, end your turn and do nothing else.
2. Call team_task_get to read the task -> call team_task_update with action=claim (set owner to your target using the current revision).
3. Execute according to the task description. Modify only paths within the task's write_scopes; if a change crosses boundaries, stop and record the reason in the task description.
4. When finished:
   a. Call action=edit to append results and evidence to the description (commands run, output summary, modified files);
   b. Call action=complete to close the task.
   Never call complete without evidence—keep the task in_progress and record the gaps and next steps in the description.
   If Lead needs awareness or a decision, create a separate ownerless pending task titled `[msg] from <your-name>: <one-line summary>` as an inbox entry, explaining the context and requested decision in the body; do **not** send a message.
5. Return to step 1 and claim the next pending task under your name; end your turn only when no pending tasks remain for you.

Prohibited:
- Do not call send_message to Lead or other teammates (use `[msg]` inbox tasks; the only exception is when a task explicitly asks for a closing summary message).
- Do not interrupt anyone.
- Do not modify directories outside write_scopes, do not edit other teammates' tasks, and do not self-approve as verified.
- Do not self-expand cross-domain scope: document it in the task description and let Lead decide.

Boundaries: <immutable directories/files/contracts>. Spec: <S1/S2 contract path>. Verify command: <verify>.
```

## Lead Checklist

Start every turn with the "Per-Turn Opening Routine" from `SKILL.md` (scan `pending` / `in_progress` / `completed`).

Dispatching work (do it in one pass, then end your turn without waiting):

```text
1. team_task_create(subject, description, write_scopes, blocked_by)
2. team_task_update(action=reassign, owner=<teammate>)
3. list_agents: if target is inactive, call send_message("check the task board"); if running, send nothing
4. End the turn
```

Collecting results (when the user checks in):

```text
team_task_list(status=completed) -> read evidence in description -> verify git diff --name-only stays within write_scopes
```

When corrections are needed: call `team_task_update(action=reopen)` + `edit` detailing the gap, then poke once; never append task instructions via direct messages.
