# Agent 模型能力分配

本文是当前 Codex 本机配置的速查表，用于避免重复检查多个配置文件。本文不替代配置文件；若内容冲突，以实际配置文件和命令输出为准。

- Codex `worker` 子 Agent 执行主力 Agentic Coding、复杂高要求推理、复杂编码与研究，使用 `gpt-5.6-sol:high`。
- Codex 探索和审查子 Agent 使用 `gpt-5.6-terra:high`。
- Codex 快速、清晰、批量的小任务子 Agent 使用 `gpt-5.6-luna:max`。
- Codex 主配置当前默认模型为 `gpt-5.6-sol`，推理等级为 `high`；主 Agent 保持会话实际选择的模型。

## Codex 主配置

配置源：`~/.codex/config.toml`。

```toml
model = "gpt-5.6-sol"
model_reasoning_effort = "high"
```

## Codex 子 Agent 角色

配置源：`~/.codex/config.toml` 的 `[agents]` 和 `~/.codex/agents/*.toml`。

| Agent | 模型 | 推理等级 | 用途 |
|---|---|---|---|
| `worker` | `gpt-5.6-sol` | `high` | 复杂实现、研究和高要求推理 |
| `explorer` | `gpt-5.6-terra` | `high` | 只读探索 |
| `reviewer` | `gpt-5.6-terra` | `high` | 只读审查 |
| `batch_worker` | `gpt-5.6-luna` | `max` | 明确、重复、批量小任务 |

子 Agent 的角色选择、回退和覆盖门禁统一由
[AGENTS.md](../AGENTS.md#agent-role-and-model-routing) 定义；本文仅记录当前配置映射。

## 仓库内 Codex Profiles

配置源：`profiles/*.config.toml`，由安装脚本链接到 `~/.codex/`。

| Profile | 模型 | 推理等级 |
| --- | --- | --- |
| `arch` | `gpt-5.6-sol` | `high` |
| `dev` | `gpt-5.6-sol` | `high` |
| `review` | `gpt-5.6-terra` | `high` |

Codex Profiles 与 Codex 子 Agent 是两套独立配置；修改一套不会同步改写另一套。

## 快速核对命令

```bash
# Codex 主配置
sed -n '1,6p' ~/.codex/config.toml

# Codex 子 Agent
sed -n '/^\[agents\]/,/^\[/p' ~/.codex/config.toml
for file in ~/.codex/agents/*.toml; do sed -n '1,5p' "$file"; done
```

## 修改规则

- 修改后使用上面的核对命令，并重启 Codex 以确保新会话重新加载配置。
- 不要把 API Key、Token 或其他敏感值写入本文件或仓库。
