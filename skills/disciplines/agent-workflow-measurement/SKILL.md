---
name: agent-workflow-measurement
description: Measure Agent or Orca session time, tool use, waiting, repetition, and workflow overhead.
---

# Agent Workflow Measurement

Measure the Agent session and keep product behavior unchanged.

## Measure

- Establish the session start/end, critical path, turns, tool calls, waits, retries, repeated reads, tests, and
  gate overhead from available evidence.
- Separate productive work, coordination, blocking, and over-execution.
- Compare the observed path with the smallest expected path for the requested outcome.
- Report missing telemetry and confidence limits. Derive wall time and product acceptance only from evidence.

## Result

Report wall time, critical-path steps, calls and waits, repetition, over-execution evidence, minimal expected path,
and actionable workflow improvements. Keep product Todo items and product tests outside this Skill unless separately requested.
