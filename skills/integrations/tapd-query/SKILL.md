---
name: tapd-query
description: Read and summarize TAPD stories, tasks, and bugs for a specified workspace or participant project.
---

# TAPD Query

This Skill reads TAPD objects and returns summaries. Keep TAPD state unchanged.

## Query

1. Parse workspace, iteration, people, status, title, priority, and custom-field filters.
2. Use the supplied `workspace_id`; otherwise call `get_user_participant_projects`, filter organization projects,
   and match by name. Ask the user to choose when multiple projects match.
3. Query stories/tasks with `get_stories_or_tasks` and `entity_type: stories`; query bugs with `get_bug`.
4. Load custom-field definitions before using `custom_field_*` filters.
5. Use `limit=50,page=1` by default. Page until complete only when requested, reporting progress.
6. Apply only filters supported by each entity type and explain unsupported mappings.

## Result

Report workspace name/ID, filters, query time, totals, returned items, and remaining items. For each item show ID,
link, title, status, owner/handler, priority, severity for bugs, iteration when present, and last update.
Distinguish empty results from permission or authentication errors. Never expose or request TAPD tokens.
