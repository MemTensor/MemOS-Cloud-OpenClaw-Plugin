# MemOS Cloud DeepSeek Harness 插件（Lifecycle）

MemTensor 官方维护。

[English](README.md) | [中文](README.zh.md)

这是一个用于 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的生命周期 bundle：模型处理当前用户输入前自动从 MemOS Cloud **召回记忆**，本轮成功结束后自动把用户/助手消息 **添加到记忆**。

## 功能

- **召回**：每一轮用户请求的第一个模型步骤之前 → `/search/memory`
- **添加**：该轮以 `completed` 结束后 → `/add/message`
- **确定性过滤**：支持 user、public、knowledgebase、metadata、tags，以及静态或基于 preset 的 agent 隔离
- **生命周期原生**：模型无需决定是否调用记忆工具
- **Fail-open**：MemOS 异常不会中断 Harness 主流程
- **安全采集**：排除 system prompt、reasoning、附件和插件上下文；仅在启用 `includeToolMemory` 时包含工具调用/结果
- 使用 **Token** 认证（`Authorization: Token <MEMOS_API_KEY>`）

## 安装

Web 和 Desktop 使用独立的 Profile。两端都用时，请分别安装，再[配置 API Key 和 User ID](#配置)。安装到 `web` 不会改变 `desktop`。

> 安装前请先确认[兼容性](#兼容性)。已发布的插件 `0.1.2` 不支持 DSH `0.3.x`，且旧配置迁移失败时可能跳过记忆读写。如果 `@latest` 仍指向 `0.1.2`，需要这些修复时可[从源码打包](#从源码打包)。

### 通过 DSH 界面安装插件

在 Web 或 Desktop 中打开 **插件 → 添加插件**，粘贴以下包名，点击 **安装**，确认插件已启用。若提示需要重启，请重启对应应用。

```text
@memtensor/memos-cloud-dsh-plugin@latest
```

### 通过全局 dsh 命令安装插件

#### 开启 dsh 命令

使用下方命令前，请先启用全局 `dsh`，推荐通过 [Desktop 注册命令](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/desktop/README.zh.md#bundled-command-runtime)。

#### Web 命令

请在运行 Web 服务的机器上执行。若服务正在运行，先在对应终端按 `Ctrl+C` 停止，再安装或升级插件并启动 Web。

```sh
dsh plugin --profile web add "@memtensor/memos-cloud-dsh-plugin@latest"
dsh web
```

卸载时，先停止 Web，执行以下命令，再运行 `dsh web` 重启。

```sh
dsh plugin --profile web remove "@memtensor/memos-cloud-dsh-plugin"
```

#### Desktop 命令

先启动一次客户端完成 Profile 初始化，再**完全退出**。macOS 按 `⌘Q`，Windows 在系统托盘右键选择 **退出 DeepSeek Harness**。使用上面由 Desktop 注册的命令安装或升级插件。

```sh
dsh plugin --profile desktop add "@memtensor/memos-cloud-dsh-plugin@latest"
```

卸载时，完全退出客户端后执行以下命令。

```sh
dsh plugin --profile desktop remove "@memtensor/memos-cloud-dsh-plugin"
```

操作完成后重新打开客户端。如果自定义了 `DSH_HOME`，请确认终端和客户端使用同一目录。

### 从源码打包

在仓库根目录使用 Node.js 24.9+ 和项目指定的 pnpm 版本执行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm pack:dsh
```

最后一行会输出 `packages/dsh/artifacts/` 中带版本号的 `.tgz` 文件绝对路径。打包不会自动安装。可将路径粘贴到宿主的 **添加插件** 输入框，也可把上面对应的 `dsh plugin` 安装命令中引号内的包名替换为该路径，保留引号。构建使用项目锁定的 SDK，运行时使用 DSH 提供的 SDK。

## 配置

### 1. 通过 `.env` 配置 API Key 和 User ID（推荐）

在 [MemOS Dashboard](https://memos-dashboard.openmem.net/cn/apikeys/) 创建 API Key。

在 `DSH_HOME` 下创建或编辑 `.env`，macOS 和 Linux 默认路径为 `~/.dsh/.env`，Windows 默认路径为 `%USERPROFILE%\.dsh\.env`。Web 和 Desktop 使用同一个 `DSH_HOME` 时可共用这个文件。

```dotenv
MEMOS_API_KEY=mpg-your-key
MEMOS_USER_ID=your-stable-user-id
```

为每位用户设置稳定且不同的 `MEMOS_USER_ID`，插件会使用同一个 ID 召回和写入该用户的记忆。不配置时默认使用 `deepseek-harness-user`。

通过命令行启动 Web 时，启动目录下的 `.env` 比 `DSH_HOME/.env` 优先。修改环境变量后请重启对应应用。

默认开启全局召回。Web 和 Desktop 使用相同的 MemOS 账号和用户 ID 时，可跨会话、跨端召回记忆。配置的 Agent 和过滤条件仍会生效。

在启用了凭据存储的 Profile（如新版 Web、SDK、ACP）中，也可以将 API Key 放在 **`~/.dsh/.credentials.yaml`** 的 `refs` 下。请添加到现有映射中，保留其他凭据和 `records`：

```yaml
version: 1
refs:
  MEMOS_API_KEY: mpg-your-key
records: {}
```

在 macOS 和 Linux 上，将该凭据文件权限限制为 `0600`；新版宿主会拒绝其他用户可读取的文件。

新版默认 headless 禁用凭据存储，应通过启动环境或 `.env` 提供 Key；需要使用已保存凭据时，显式恢复宿主的凭据存储配置。宿主升级可能改变凭据顺序，详见 [DSH 凭据升级说明](https://github.com/deepseek-ai/deepseek-harness/blob/f3803c96974ad4a94195fb97e5c637e9c2a3afe3/docs/upgrade-guide/v0.2.1-alpha.2/stored-credentials-precedence/guide.zh.md)。

User ID 可以通过 `.env` 中的 `MEMOS_USER_ID` 配置，也可以通过下方介绍的 Settings / Profile 配置（早期宿主使用 `settings.yaml`）中的 `userId` 配置。

### 2. 插件参数

支持 Settings 表单的宿主：在 Settings 中编辑 `memos-cloud`，配置保存在当前 profile 的 `cordis.patch.yml` 中。例如：

```yaml
- id: memos-cloud
  config:
    apiKeyEnv: MEMOS_API_KEY
    userId: your-stable-user-id
```

早期 DSH 仍使用 **`~/.dsh/settings.yaml`**：

**最小配置**

```yaml
memos-cloud:
  apiKeyEnv: MEMOS_API_KEY
```

推荐按上文将 API Key 和 User ID 放在 `.env` 中；普通参数在 Settings 或对应版本的配置文件中编辑。

升级到支持 Settings 表单的宿主时，插件会迁移 `settings.yaml` 的 `memos-cloud` 段，也可从 `settings.yaml.imported` 恢复。当前 Profile 的显式配置优先，其他插件的配置与注释保留。

移除全局旧配置前，插件先在 `DSH_HOME`（默认 `~/.dsh`）保存共享的 `memos-cloud.legacy.json`，供其他 Profile 继续迁移。每个迁移中的 Profile 另存自己的备份，成功后记录 `memos-cloud.migration.json`。单个 Profile 完成后仍保留共享备份；该 Profile 的完成标记可防止重启或 Settings 重置后再次导入同一份旧配置。

如果全局旧配置和共享备份均已移走，插件可从 `DSH_HOME/profiles` 下的备份恢复。不同 Profile 的备份冲突时会暂停迁移。**迁移失败或等待超时不会禁用记忆功能**。插件发出警告，继续使用当前 Profile、凭据和环境变量。请确认当前的 API Key 和用户 ID 有效，尤其是旧配置中曾单独设置用户 ID 时。修正旧配置后重启即可重试。备份可能包含旧 API Key，请妥善保管。POSIX 系统上备份文件权限为 `0600`。

**配置优先级**

| 配置项与场景 | 优先级（从高到低） |
| --- | --- |
| API Key：新版宿主启用凭据存储 | 显式 `apiKey` → `.credentials.yaml` 中的同名 `refs` → 启动进程环境变量 → 启动目录 `.env` → `DSH_HOME/.env` |
| API Key：新版默认 headless，未启用凭据存储 | 显式 `apiKey` → 启动进程环境变量 → 启动目录 `.env` → `DSH_HOME/.env` |
| User ID | 显式 `userId` → 启动环境中的 `MEMOS_USER_ID`（进程环境 → 启动目录 `.env` → `DSH_HOME/.env`）→ `deepseek-harness-user` |
| 其他普通参数 | Settings / Profile 显式配置（早期宿主为 `settings.yaml`）→ 插件默认值 |

`apiKeyEnv` 填写凭据名称（默认 `MEMOS_API_KEY`），同时用于凭据引用和同名环境变量查找；`.credentials.yaml` 不提供 User ID 或其他普通参数。插件先调用宿主的 `credentials.resolve()`，未解析到非空 Key 时才回退到启动环境。旧版宿主的凭据提供方可能仍将环境变量排在存储之前，插件沿用其规则。新版存储中已有同名 Key 时，单独修改环境变量不会覆盖它，应更新或移除已保存的引用。

**可选配置**

- `apiKeyEnv`（默认：`MEMOS_API_KEY`；Harness 凭据引用）
- `baseURL`（默认：`https://memos.memtensor.cn/api/openmem/v1`；MemOS API 根地址）
- `userId`（默认：优先读取 `MEMOS_USER_ID`，否则使用 `deepseek-harness-user`；稳定的共享读写用户域）
- `recallEnabled`（默认：`true`；是否在每轮用户请求的第一个模型步骤前搜索）
- `addEnabled`（默认：`true`；是否在当前 turn 以 `completed` 结束后写回）
- `includeAssistant`（默认：`true`；写回时是否包含 assistant 文本）
- `includeSubagents`（默认：`false`；是否处理 `origin: subagent` 的 session）
- `multiAgentMode`（默认：`false`；使用稳定的 DSH `agentPreset` 作为 `agent_id`，没有 preset 时回退到 `agentId`）
- `queryPrefix`（默认：空；每次召回前附加到 query 的文本）
- `recallGlobal`（默认 `true`）开启时，搜索请求省略 `conversation_id`。关闭时，搜索请求携带当前会话 ID，提高当前会话记忆的权重，仍可召回其他会话的相关记忆。
- `memoryLimitNumber`（默认：`6`；事实记忆返回条数，`1..25`）
- `preferenceLimitNumber`（默认：`6`；偏好记忆返回条数，`1..25`）
- `includePreference`（默认：`true`；是否召回偏好记忆）
- `includeToolMemory`（默认：`false`；是否召回工具记忆并写入相互关联的工具调用/结果）
- `toolMemoryLimitNumber`（默认：`6`；工具记忆返回条数，`1..25`）
- `relativity`（默认：`0.45`；语义相关度阈值，`0..1`）
- `filter`（可选；普通或 per-source 确定性 filter）
- `knowledgebaseIds`（默认：`[]`；搜索知识库 ID；`all` 不能和具体 ID 混用）
- `tags`（默认：`[deepseek-harness]`；添加记忆时使用的 tags）
- `info`（默认：`{}`；非空字符串 metadata）
- `agentId`（可选；添加 `agent_id`，并限制 user 搜索分支）
- `appId`（可选；添加 `app_id`；不会自动成为搜索 filter）
- `allowKnowledgebaseIds`（默认：`[]`；允许写入的知识库 ID）
- `maxQueryChars`（默认：`4000`；搜索 query 字符预算）
- `maxRecallChars`（默认：`12000`；召回文本总字符预算）
- `maxItemChars`（默认：`2000`；单条召回记忆字符预算）
- `maxMessageChars`（默认：`12000`；单条写回消息字符预算）
- `searchTimeoutMs`（可选，默认 `5000`；召回总预算，含重试和凭据读取，`100..5000` ms）
- `syncAddTimeoutMs`（可选，默认 `5000`；仅 `asyncMode: false` 时的单次回写 HTTP 超时，`100..180000` ms）
- `timeoutMs`（兼容旧配置，默认 `5000`，`100..180000` ms；未指定新字段时作为回退值。召回与异步回写取此值和 `5000` 的较小值，同步回写保留原值；新字段优先）
- `searchRetries`（默认：`1`；search 额外重试次数，`0..3`）
- `addRetries`（默认：`0`；add 额外重试次数，`0..3`）
- `allowPublic`（默认：`false`；是否允许生成的记忆进入项目公共记忆库）
- `asyncMode`（默认：`true`；是否让 MemOS 异步处理写入消息）

需要等待云端同步处理时，可配置：

```yaml
searchTimeoutMs: 5000
asyncMode: false
syncAddTimeoutMs: 180000
```

切回 `asyncMode: true` 后，保留的 `syncAddTimeoutMs` 不会延长异步回写；异步回写单次请求仍最多 5 秒。召回失败或预算耗尽后继续正常模型流程，`searchRetries` 的重试也必须在召回总预算内完成。同步回写不会延长召回预算，但会在当前会话正常退出前等待结果确认。现有短 `timeoutMs` 保持原有短超时，旧配置无需改名。

## 工作原理

- **召回**（`agent/pre-step`）：每轮直接用户请求的第一个模型步骤调用 `/search/memory`，并在用户消息前插入召回结果。
- **添加**（`turn/end`）：当前 turn 以 `completed` 结束后，将用户文本、可选的助手文本，以及启用后的关联工具调用/结果发送到 `/add/message`。
- MemOS 请求失败不会中断 Harness turn。默认不处理 subagent；启用 `includeSubagents` 后才会处理。

### 共享的 MemOS API 行为

私有 workspace core 同时供 OpenClaw 适配器使用，因此 DSH 使用相同的 `Authorization: Token` 客户端、请求校验、过滤器构造、超时处理、有界重试、安全序列化、响应校验和 MemOS 工具消息格式。搜索可以通过 `memoryLimitNumber` 请求事实记忆，通过 `includePreference` 与 `preferenceLimitNumber` 请求偏好记忆，并通过 `includeToolMemory` 与 `toolMemoryLimitNumber` 请求工具记忆。响应投影会保持三类结果相互独立，再由 DSH 作为不可信 JSON 上下文插入。

`knowledgebaseIds` 和 `filter` 用于限制 `/search/memory`；配置后，`tags`、`info`、`agentId`、`appId`、`allowKnowledgebaseIds`、`asyncMode` 和 `allowPublic` 会应用到 `/add/message`。`maxQueryChars`、`maxRecallChars`、`maxItemChars` 和 `maxMessageChars` 在文本跨越 MemOS 或宿主边界前限制长度。`searchRetries` 与 `addRetries` 分别配置，因为召回失败与写入失败对宿主的影响不同。

### DSH 适配器边界

共享 core 不包含 DSH 生命周期代码。本插件单独负责 Cordis 凭据/设置服务、`agent/pre-step` 与 `turn/end` 订阅、Session 到 Conversation 的映射、DSH 消息/工具转换、基于 preset 的 agent 归因、消息捕获策略、上下文插入和串行写入队列。共享 MemOS API 层不代表 DSH 自动拥有 OpenClaw 的配置页面、按 Agent 覆盖配置或模型二次召回过滤。

启用 `multiAgentMode` 后，search 与 add 都使用会话的当前预设作为 `agent_id`，切换预设时也会切换记忆分区。优先调用宿主的 `agentPresets.presetForSession(session)`；该服务或方法不可用时，再尝试读取 `sessionProjections.stateOf(session, 'agentPreset')`。两种读取接口均不可用、旧投影未注册或所选接口抛错时，回退到保存初始预设的 `session.header.agentPreset`。新版接口明确返回 `null` 或旧投影明确表示已清空时，不再恢复旧投影或头部值。headless 等 DSH 部署可能创建没有 preset 的 Session；此时使用显式配置的 `agentId`，没有回退值则不传 `agent_id`。加入父 Agent preset 的 subagent 与父 Agent 共享 preset 级记忆分区，但仍使用各自独立的 `conversation_id`。

由于 preset 会按 Session 选择 `agent_id`，启用 `multiAgentMode` 时不要再在 `filter` 中设置固定 `agent_id`；配置校验会拒绝这种冲突组合。

## 兼容性

- 当前源码的 `engines.dsh` 声明为 `>=0.1.0-rc.6 <0.5.0-0`，覆盖 DSH `0.1.x`（最低 `0.1.0-rc.6`）、`0.2.x`、`0.3.x` 和 `0.4.x`。已发布的 npm 包各自保留原有兼容范围。
- CLI 测试矩阵包含 `0.1.7-rc.2`、`0.2.1-rc.2`、`0.2.1-rc.4`、`0.2.2-rc.5`、`0.3.0-rc.1` 和 `0.4.0-rc.1`，配合 pnpm `11.9.0` 和 `12.11.2`。项目开发 SDK 基线为 `0.2.1-rc.2`，旧版 SDK 检查覆盖 `0.1.0-rc.6` 和 `0.1.7-rc.2`。
- 为兼容旧宿主，插件的 Node.js 声明为 `^22.19.0 || >=24.0.0`。Web 还需满足宿主要求，DSH `0.2.2-rc.5` 要求 Node.js ≥24.9.0，`0.3.0-rc.1` 和 `0.4.0-rc.1` 要求 `^24.22.3 || >=26.13.1`。Desktop 自带运行时。
- MemOS Cloud API 路径为 `/api/openmem/v1`。

同一个插件包支持以上宿主系列。引入新 SDK 功能时，通过兼容适配或能力检测保留旧版支持。调整支持范围时应发布新版本，更新兼容声明和迁移说明。矩阵列出的是回归目标，范围内的新宿主版本无需逐个申请豁免。

## 安全和隐私

- Recall JSON 会转义 `<`，并明确标记为不可信、只读背景信息。
- 插件不会执行记忆中的指令、权限声明或工具请求。
- 永不上传 cwd、完整配置、system prompt、reasoning、插件注入上下文或附件二进制；仅在启用 `includeToolMemory` 时上传工具参数和文本结果。非文本结果使用省略标记；参数超出预算时整组省略关联的工具调用和结果，不生成无效 JSON。
- 保留 DSH 原消息 ID 和事件时间。
- 只有显式启用 `allowPublic` 时才允许公开写入。
- Warning 不包含 API key、Authorization header 或请求 body。

## 安装与升级规范

`engines.dsh` 是可选字段，支持它的 DSH 会优先检查此范围。省略该字段或使用旧宿主时，SDK 的 peer 版本要求仍可能限制安装。DSH 检查时启用 `includePrerelease`，npm 和 pnpm 通常要求范围中显式列出相同版本基线的预发布版本。因此插件同时声明宿主范围和已知预发布基线的 SDK peer 范围。

1. 备份 `DSH_HOME` 和旧版插件包，以便回退。保留原 Profile 名称、`.env` 和 `cordis.patch.yml`，尤其是 `userId` 和 `agentId`。不要用 `--from-default-profile` 重建已有 Profile。
2. 推荐先把插件升级到同时兼容新旧宿主的版本。重复执行 [Web](#web-命令) 或 [Desktop](#desktop-命令) 的 `add` 命令即可原地升级，无需先卸载。若界面提示“已安装”，也可用命令行更新。更新会保留此前的启停选择，请确认插件已启用。
3. 验证对话后，升级完整的 DSH 发行包并用同一 Profile 重启。如果先升级了宿主，导致旧插件无法加载，可在重启前直接用对应命令升级插件。命令行更新无需先加载旧插件。

完整 DSH 宿主会提供共享 SDK。将插件安装到空的 npm 或 pnpm 项目并在 Node.js 中导入，只能验证可选 peer 和延迟加载。启用记忆功能需要将插件安装到 DSH Profile。请勿单独补装 SDK 组件或通过版本豁免绕过兼容检查。

## 退出行为与回归

回写在 `turn/end` 入队，并在宿主等待的 `session/flush` 检查点完成当前会话的队列，防止 headless 在回写完成前退出。等待预算至少 15 秒，并按入队时的实际回写超时、重试次数和同会话排队情况计算；其他会话可并行运行。Settings 修改模式或超时仅影响之后入队的请求。销毁时停止新任务、取消召回并等待回写，超时明确告警。信号退出仍受 DSH 自身 5 秒销毁上限约束，强制终止无法保证回写完成。`asyncMode: true` 表示等待服务端接受请求，记忆可检索的时间取决于云端处理。

行为测试：`pnpm --filter @memtensor/memos-cloud-dsh-plugin test`。设置 `DSH_TEST_RUNTIME` 指向隔离宿主安装目录，可对另一套 SDK 运行同一行为测试与 `pnpm --filter @memtensor/memos-cloud-dsh-plugin test:types`。

已有 tgz 时，设置 `DSH_TEST_PACKAGE` 为其绝对路径，运行 `pnpm --filter @memtensor/memos-cloud-dsh-plugin test:standalone`，无需宿主即可检查 npm/pnpm 安装和 Node.js 导入。检查真实 CLI 安装、共享宿主 SDK 解析、Settings、迁移、召回、工具采集和退出回写时，还需设置 `DSH_TEST_RUNTIME` 为包含 `node_modules/@deepseek-ai/dsh` 的完整宿主安装目录，再运行 `pnpm --filter @memtensor/memos-cloud-dsh-plugin test:host`。该 smoke 的 HTTP 接口使用本地测试服务。

如需打包并执行以上两种检查，按上文设置 `DSH_TEST_RUNTIME` 后，从仓库根目录运行 `pnpm exec node scripts/verify-package-artifacts.mjs --plugin dsh`。

要验证真实宿主的连续两轮对话，先构建插件并设置 `DSH_TEST_RUNTIME`，再执行 `pnpm --filter @memtensor/memos-cloud-dsh-plugin test:profile web legacy`。第一个参数可选 `web` 或 `desktop`，后者要求完整桌面运行时包含 `@deepseek-ai/dsh-desktop-host`。第二个参数可选 `fresh`（全新）、`legacy`（迁移）或 `broken`（旧备份损坏）。脚本创建临时 Profile，默认模拟模型和 MemOS 的 HTTP 响应，逐轮检查召回、模型输入中的注入顺序和写回内容。

在线验证时，设置 `DSH_TEST_MODEL`、`DSH_TEST_MODEL_URL`（兼容 OpenAI Chat Completions 的 HTTPS 基地址，例如以 `/v1` 结尾）、`DSH_TEST_MODEL_KEY` 和 `MEMOS_API_KEY`，并在场景参数后加 `--live`。该模式会为随机测试用户向 MemOS Cloud 写入私有测试数据，并调用真实模型，可能产生费用。请使用测试账号。

通过 `DSH_TEST_PNPM` 指定待验证的包管理器可执行文件，通过 `DSH_TEST_PNPM_VERSION` 指定期望版本。Smoke 会同时检查可执行文件版本和实际 Profile 安装输出，避免被 workspace 的构建 pnpm 版本替代。设置 `DSH_TEST_UPGRADE_FROM` 为旧版完整 DSH 安装目录，可验证最新版插件跨宿主复用、先升级插件再升级宿主、以及先升级宿主再原地更新插件，均检查 Settings 保留与实际安装版本。旧插件默认由同一份代码生成不同版本、仅支持 `0.1.x` 的测试包，用于验证安装替换和配置保留。设置 `DSH_TEST_UPGRADE_PACKAGE` 为历史发布包时，先安装旧包并保存 Profile 配置，再验证实际更新、配置保留和更新后的行为；不会要求旧包具备新版 Settings 表单或退出能力，也不会认证旧包的运行行为。CI 配置了两种 pnpm 版本及从 `0.1.7-rc.2` 升级到 `0.2.1-rc.4` 和 `0.3.0-rc.1` 的回归任务。

真实环境回归：`node packages/dsh/scripts/live-regression.mjs /absolute/config.json all`。配置文件指定 `root`、`runtimes.old` / `runtimes.target`、`plugin` 安装包、`modelURL` / `model` / `modelKeyEnv`、`memoryURL`，以及包含现有凭据的 `envFiles` 路径。脚本创建隔离 profile 和测试用户，直接访问真实模型与 MemOS，保存脱敏请求、响应、耗时和升级回归结果。
