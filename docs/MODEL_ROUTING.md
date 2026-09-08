# Agent 模型能力分配

本文是当前 OMP/Codex 本机配置的速查表，用于避免重复检查多个配置文件。本文不替代配置文件；若内容冲突，以实际配置文件和命令输出为准。

- Codex `worker` 子 Agent 执行主力 Agentic Coding、复杂高要求推理、复杂编码与研究，使用 `gpt-5.6-sol:high`。
- Codex 探索和审查子 Agent 使用 `gpt-5.6-terra:high`。
- Codex 快速、清晰、批量的小任务子 Agent 使用 `gpt-5.6-luna:max`。
- Chamoji 下三个 GPT-5.6 模型的 OMP 上下文窗口统一限制为 `272000`，以避免进入更高输入计费区间。
- Codex 主配置独立于 OMP，当前默认模型为 `gpt-5.6-sol`，推理等级为 `high`；主 Agent 保持会话实际选择的模型。

## OMP 全局角色

配置源：`~/.omp/agent/config.yml` 的 `modelRoles`。

| 角色 | 当前模型选择器 | 用途 |
| --- | --- | --- |
| `default` | `chamoji/gpt-5.6-sol:high` | 普通 OMP 会话默认模型 |
| `task` | `chamoji/gpt-5.6-sol:high` | 主力任务 Agent |
| `designer` | `chamoji/gpt-5.6-terra:high` | UI/UX 设计 Agent |
| `plan` | `chamoji/gpt-5.6-sol:high` | 架构规划与复杂推理 |
| `review` | `chamoji/gpt-5.6-terra:high` | 交付前代码审查 |
| `security` | `chamoji/gpt-5.6-terra:high` | 安全审查 |
| `smol` | `chamoji/gpt-5.6-luna:max` | 搜索、资料查询、测试和轻量任务 |
| `tiny` | `chamoji/gpt-5.6-luna:max` | 标题、记忆、自动思考分类和异常停止检测等后台任务 |
| `commit` | `chamoji/gpt-5.6-luna:max` | 提交信息与变更摘要生成 |

### Agent 类型映射

配置源：`~/.omp/agent/config.yml` 的 `task.agentModelOverrides`。

| Agent 类型 | 角色 |
| --- | --- |
| `task` | `@task` |
| `scout` | `@smol` |
| `librarian` | `@smol` |
| `sonic` | `@smol` |
| `designer` | `@designer` |
| `reviewer` | `@review` |
| `security-reviewer` | `@security` |

`task` 工具的模型优先级为：`task.agentModelOverrides` > Agent frontmatter 的 `model` > 父会话模型。角色别名通过 `modelRoles` 展开。

## 上下文窗口限制

配置源：`~/.omp/agent/models.yml` 的 `providers.chamoji.modelOverrides`。

| `chamoji` | `gpt-5.6-luna` | `272000` |
| `chamoji` | `gpt-5.6-terra` | `272000` |
| `chamoji` | `gpt-5.6-sol` | `272000` |

该设置是 OMP 模型注册表使用的本地上下文上限，会让 compaction 更早触发；它不是服务端硬限制，也不影响其他 Provider 的同名模型。

## Codex 与 OMP 的边界

### Codex 主配置

配置源：`~/.codex/config.toml`。

```toml
model = "gpt-5.6-sol"
model_reasoning_effort = "high"
```

这只控制 Codex 主配置，不会自动修改 OMP 的 `modelRoles`。

### Codex 子 Agent 角色

配置源：`~/.codex/config.toml` 的 `[agents]` 和 `~/.codex/agents/*.toml`。

| Agent | 模型 | 推理等级 | 用途 |
|---|---|---|---|
| `worker` | `gpt-5.6-sol` | `high` | 复杂实现、研究和高要求推理 |
| `explorer` | `gpt-5.6-terra` | `high` | 只读探索 |
| `reviewer` | `gpt-5.6-terra` | `high` | 只读审查 |
| `batch_worker` | `gpt-5.6-luna` | `max` | 明确、重复、批量小任务 |

子 Agent 的角色选择、回退和覆盖门禁统一由
[AGENTS.md](../AGENTS.md#agent-role-and-model-routing) 定义；本文仅记录当前配置映射。

### 仓库内 Codex Profiles

配置源：`profiles/*.config.toml`，由安装脚本链接到 `~/.codex/`。

| Profile | 模型 | 推理等级 |
| --- | --- | --- |
| `arch` | `gpt-5.6-sol` | `high` |
| `dev` | `gpt-5.6-sol` | `high` |
| `review` | `gpt-5.6-terra` | `high` |

Codex Profiles、Codex 子 Agent 与 OMP 全局角色是三套独立配置；修改一套不会同步改写另外两套。

## 快速核对命令

```bash
# OMP 配置目录
omp config path

# OMP 角色与 Agent 映射
omp config get modelRoles --json
omp config get task.agentModelOverrides --json
omp config get defaultThinkingLevel --json

# 核对 Chamoji GPT-5.6 的实际上下文窗口
omp models find gpt-5.6 --json \
  | jq '[.models[] | select(.provider == "chamoji") | {id, contextWindow, maxTokens}]'

# Codex 主配置
sed -n '1,6p' ~/.codex/config.toml

# Codex 子 Agent
sed -n '/^\[agents\]/,/^\[/p' ~/.codex/config.toml
for file in ~/.codex/agents/*.toml; do sed -n '1,5p' "$file"; done
```

## 修改规则

- 修改 OMP 角色时使用完整 `modelRoles` JSON 记录：

  ```bash
  omp config set modelRoles '{"default":"chamoji/gpt-5.6-sol:high", ...}'
  ```

  `omp config set modelRoles.default ...` 不是有效写法；`modelRoles` 是一个整体 record。

- 修改上下文窗口时，在 `~/.omp/agent/models.yml` 的 `chamoji.modelOverrides` 下按模型 ID 设置 `contextWindow`，然后执行 `omp models refresh`。
- 修改后使用上面的核对命令，并重启 OMP/Codex 以确保已运行会话重新加载配置。
- 不要把 API Key、Token 或其他敏感值写入本文件或仓库。
