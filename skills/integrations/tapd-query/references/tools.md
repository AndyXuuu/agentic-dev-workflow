# TAPD Query Tools

Validated tool version: `mcp-server-tapd 8.0.81`. A TAPD workspace is a project space keyed by `workspace_id`.

## Project discovery

`get_user_participant_projects(nick="")` lists participant projects. Filter `category=organization`. Ask the user
to choose when multiple names match.

## Stories and tasks

`get_stories_or_tasks(workspace_id, options)` requires:

```json
{"entity_type":"stories","limit":50,"page":1}
```

Supported filters include `id`, `name`, `v_status`/`status`, `owner`, `developer`, `creator`, `cc`, iteration,
category, priority, work-item type, hierarchy, fields, and configured `custom_field_*` values. Load custom-field
definitions with `get_entity_custom_fields` before filtering them.

## Bugs

`get_bug(workspace_id, options)` supports `id`, `title`, `status`, `priority_label`, `severity`, `fields`, paging,
and configured custom fields. Use the returned `base_url` to build bug links.

## Counts and paging

Use count tools only when list results do not include counts. Page with `limit=50,page=1` by default and continue
only when the user requests complete results. Apply only filters supported by each entity type.
