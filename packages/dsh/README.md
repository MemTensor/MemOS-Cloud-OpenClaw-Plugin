# MemOS Cloud DeepSeek Harness Plugin (Lifecycle)

Official plugin maintained by MemTensor.

[English](README.md) | [中文](README.zh.md)

A lifecycle bundle for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) that **recalls** relevant memories from MemOS Cloud before the model starts the current turn and **adds** the completed user/assistant turn back to MemOS Cloud afterward.

## Features

- **Recall**: before the first model step of every user turn → `/search/memory`
- **Add**: after that turn ends with `completed` → `/add/message`
- **Deterministic filters**: user, public, knowledge-base, metadata, tags, and static or preset-based agent isolation
- **Lifecycle-native**: memory is automatic; the model does not decide whether to call a memory tool
- **Fail-open**: MemOS errors never interrupt the Harness turn
- **Safe capture**: excludes system prompts, reasoning, attachments, and plugin context; tool calls/results are included only when `includeToolMemory` is enabled
- Uses **Token** auth (`Authorization: Token <MEMOS_API_KEY>`)

## Install

Web and Desktop use separate profiles. Install the plugin once in each app you use, then [configure your API key and user ID](#configuration). Installing into `web` leaves `desktop` unchanged.

> Check [compatibility](#compatibility) before installing. The published plugin `0.1.2` excludes DSH `0.3.x` and can skip memory operations after a settings migration fails. If `@latest` still resolves to `0.1.2`, use a compatible [source build](#build-from-source) for these fixes.

### Install through the DSH interface

In Web or Desktop, open **Plugins → Add plugin**, paste the package name below, click **Install**, then check that the plugin is enabled. Restart the app if prompted.

```text
@memtensor/memos-cloud-dsh-plugin@latest
```

### Install with the global dsh command

#### Enable the dsh command

Before running the commands below, follow the official [Desktop command registration guide](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/desktop/README.md#bundled-command-runtime) to enable `dsh`.

#### Web commands

Run these on the machine hosting Web. Stop a running Web server with `Ctrl+C` in its terminal, then install or update the plugin and start Web.

```sh
dsh plugin --profile web add "@memtensor/memos-cloud-dsh-plugin@latest"
dsh web
```

To uninstall, stop Web, run the following command and restart with `dsh web`.

```sh
dsh plugin --profile web remove "@memtensor/memos-cloud-dsh-plugin"
```

#### Desktop commands

Launch Desktop at least once to initialize its profile, then **quit completely** before changing plugins. Use `⌘Q` on macOS or **Quit DeepSeek Harness** from the Windows system tray. Use the Desktop command registered above to install or update.

```sh
dsh plugin --profile desktop add "@memtensor/memos-cloud-dsh-plugin@latest"
```

To uninstall, quit Desktop and run the following command.

```sh
dsh plugin --profile desktop remove "@memtensor/memos-cloud-dsh-plugin"
```

Reopen Desktop after either operation. If you set `DSH_HOME`, make sure the terminal and the app use the same directory.

### Build from source

From the repository root, use Node.js 24.9+ and the workspace's pnpm version.

```sh
pnpm install --frozen-lockfile
pnpm pack:dsh
```

The last line gives the absolute path to the versioned `.tgz` in `packages/dsh/artifacts/`. Packaging alone does not install it. Paste the path into **Add plugin** on the host machine, or replace the quoted package name in the appropriate `dsh plugin` install command above with the quoted file path. The workspace pins the build SDK. The installed plugin uses the SDK supplied by DSH.

## Configuration

### 1. API Key and User ID via `.env` (Recommended)

Create a MemOS API key at [MemOS Dashboard](https://memos-dashboard.openmem.net/cn/apikeys/).

Create or edit `.env` in `DSH_HOME`. The default path is `~/.dsh/.env` on macOS and Linux or `%USERPROFILE%\.dsh\.env` on Windows. Web and Desktop can share this file when they use the same `DSH_HOME`.

```dotenv
MEMOS_API_KEY=mpg-your-key
MEMOS_USER_ID=your-stable-user-id
```

Use a stable, distinct `MEMOS_USER_ID` for each user's memories. The plugin uses this same ID for both recall and add. If it is omitted, the default is `deepseek-harness-user`.

When you launch Web from a terminal, `.env` in the launch directory takes precedence over `DSH_HOME/.env`. Restart each affected app after editing environment variables.

Global recall is enabled by default. Web and Desktop can recall memories across sessions and apps when they use the same MemOS account and user ID. Agent and filter restrictions still apply.

In a profile with credential storage enabled (such as current Web, SDK, or ACP), you can store the API key in **`~/.dsh/.credentials.yaml`** under `refs`. Add it to the existing mapping and preserve other credentials and `records`:

```yaml
version: 1
refs:
  MEMOS_API_KEY: mpg-your-key
records: {}
```

On macOS and Linux, restrict this credentials file to mode `0600`; current hosts reject files readable by other users.

The current default headless profile disables credential storage; supply its key through the launch environment or `.env`. To use saved credentials there, explicitly restore the host's credential storage configuration. Host upgrades can change credential precedence; see the [DSH credential upgrade guide](https://github.com/deepseek-ai/deepseek-harness/blob/f3803c96974ad4a94195fb97e5c637e9c2a3afe3/docs/upgrade-guide/v0.2.1-alpha.2/stored-credentials-precedence/guide.md).

Configure the user ID using either `MEMOS_USER_ID` in `.env` or `userId` in the Settings / profile configuration described below (`settings.yaml` on earlier hosts).

### 2. Plugin Settings

On hosts with Settings forms, edit `memos-cloud` in Settings. Values persist in the active profile's `cordis.patch.yml`, for example:

```yaml
- id: memos-cloud
  config:
    apiKeyEnv: MEMOS_API_KEY
    userId: your-stable-user-id
```

Earlier hosts still use **`~/.dsh/settings.yaml`**:

**Minimal config**

```yaml
memos-cloud:
  apiKeyEnv: MEMOS_API_KEY
```

Keep credentials in `.env` as above; edit ordinary options in Settings or the configuration file for your host version.

When upgrading to a host with Settings forms, the plugin migrates its section of `settings.yaml` and can recover it from `settings.yaml.imported`. Explicit values in the active profile take precedence. Other plugins' sections and comments are preserved.

Before removing the global section, the plugin saves a shared `memos-cloud.legacy.json` under `DSH_HOME` (default `~/.dsh`) so other profiles can migrate later. Each migrating profile keeps its own backup and records completion in `memos-cloud.migration.json`. Completing one profile keeps the shared archive; its completion marker prevents re-importing the same legacy snapshot after a restart or Settings reset.

If the global section and shared archive are gone, the plugin can recover a backup from `DSH_HOME/profiles`. Conflicting backups pause migration. **A failed or timed-out migration does not disable memory.** The plugin warns and continues with the active profile, credentials and environment. Check your current API key and user ID, especially if the user ID existed only in the legacy settings. Correct the old configuration and restart to retry. Keep the backups private because they may contain an old API key. On POSIX systems they use mode `0600`.

**Configuration precedence**

| Option and scenario | Precedence, highest first |
| --- | --- |
| API key: current host with credential storage enabled | Explicit `apiKey` → matching `refs` entry in `.credentials.yaml` → inherited process environment → launch-directory `.env` → `DSH_HOME/.env` |
| API key: current default headless, without credential storage | Explicit `apiKey` → inherited process environment → launch-directory `.env` → `DSH_HOME/.env` |
| User ID | Explicit `userId` → `MEMOS_USER_ID` in the launch environment (process → launch-directory `.env` → `DSH_HOME/.env`) → `deepseek-harness-user` |
| Other ordinary options | Explicit Settings / profile values (`settings.yaml` on earlier hosts) → plugin defaults |

Set `apiKeyEnv` to the credential name (default: `MEMOS_API_KEY`), used for both the credential reference and the matching environment variable. The credentials file does not supply a user ID or other ordinary options. The plugin calls the host's `credentials.resolve()` first, falling back to the launch environment only when no non-empty key resolves. Older host providers may still prioritize the environment over storage; the plugin follows their rules. On current hosts with a saved key for that reference, changing the environment alone does not override it; update or remove the saved reference.

**Optional config**

- `apiKeyEnv` (default: `MEMOS_API_KEY`; Harness credential reference)
- `baseURL` (default: `https://memos.memtensor.cn/api/openmem/v1`; MemOS API root)
- `userId` (default: `MEMOS_USER_ID`, then `deepseek-harness-user`; stable shared read/write user namespace)
- `recallEnabled` (default: `true`; search before the first model step of each user turn)
- `addEnabled` (default: `true`; add after the current turn ends with `completed`)
- `includeAssistant` (default: `true`; include assistant text in add)
- `includeSubagents` (default: `false`; process sessions with `origin: subagent`)
- `multiAgentMode` (default: `false`; use the stable DSH `agentPreset` as `agent_id`, falling back to `agentId` when no preset exists)
- `queryPrefix` (default: empty; text prepended to every recall query)
- `recallGlobal` defaults to `true`. When enabled, search requests omit `conversation_id`. When disabled, they include the current conversation ID to give its memories more weight. Relevant memories from other conversations can still appear.
- `memoryLimitNumber` (default: `6`; factual result limit, `1..25`)
- `preferenceLimitNumber` (default: `6`; preference result limit, `1..25`)
- `includePreference` (default: `true`; recall preference memories)
- `includeToolMemory` (default: `false`; recall tool memories and add correlated tool calls/results)
- `toolMemoryLimitNumber` (default: `6`; tool-memory result limit, `1..25`)
- `relativity` (default: `0.45`; semantic threshold, `0..1`)
- `filter` (optional; ordinary or per-source deterministic filter)
- `knowledgebaseIds` (default: `[]`; KB IDs to search; `all` cannot be mixed with concrete IDs)
- `tags` (default: `[deepseek-harness]`; tags for add)
- `info` (default: `{}`; non-blank string metadata)
- `agentId` (optional; add `agent_id` and constrain the user search branch)
- `appId` (optional; add `app_id`; not an automatic search filter)
- `allowKnowledgebaseIds` (default: `[]`; KB IDs allowed for writes)
- `maxQueryChars` (default: `4000`; search query character budget)
- `maxRecallChars` (default: `12000`; total recalled-text budget)
- `maxItemChars` (default: `2000`; per-item recalled-text budget)
- `maxMessageChars` (default: `12000`; per-message add budget)
- `searchTimeoutMs` (optional, default: `5000`; total recall budget including retries and credential lookup, `100..5000` ms)
- `syncAddTimeoutMs` (optional, default: `5000`; per-attempt write HTTP timeout only with `asyncMode: false`, `100..180000` ms)
- `timeoutMs` (legacy fallback, default: `5000`, `100..180000` ms; omitted new fields inherit this value. Recall and async writes cap it at `5000`; sync writes retain it. Explicit new fields take precedence)
- `searchRetries` (default: `1`; extra search attempts, `0..3`)
- `addRetries` (default: `0`; extra add attempts, `0..3`)
- `allowPublic` (default: `false`; allow generated memories to enter the public project store)
- `asyncMode` (default: `true`; ask MemOS to process added messages asynchronously)

To wait for synchronous cloud processing, use:

```yaml
searchTimeoutMs: 5000
asyncMode: false
syncAddTimeoutMs: 180000
```

Switching back to `asyncMode: true` ignores the retained `syncAddTimeoutMs`; async write attempts still take at most five seconds. Recall failure or budget expiry lets the model turn continue, with all `searchRetries` sharing the recall budget. A slow synchronous write does not extend recall, but its session waits for confirmation before normal exit. Existing short `timeoutMs` values keep their shorter limits, and legacy configurations require no field renaming.

## How It Works

- **Recall** (`agent/pre-step`): on the first model step of each direct user turn, the plugin calls `/search/memory` and inserts the results before the user message.
- **Add** (`turn/end`): after a turn ends with `completed`, the plugin sends the user text, optional assistant text, and—when enabled—correlated tool calls/results to `/add/message`.
- MemOS failures do not interrupt the Harness turn. Subagent sessions are excluded unless `includeSubagents` is enabled.

### Shared MemOS API behavior

The private workspace core is also used by the OpenClaw adapter. DSH therefore uses the same `Authorization: Token` client, request validation, filter construction, timeout handling, retry bounds, safe serialization, response validation, and MemOS tool-message wire types. Search can request factual memories with `memoryLimitNumber`, preferences with `includePreference` and `preferenceLimitNumber`, and tool memories with `includeToolMemory` and `toolMemoryLimitNumber`. The response projector keeps these categories separate before DSH inserts the resulting untrusted JSON context.

`knowledgebaseIds` and `filter` constrain `/search/memory`. `tags`, `info`, `agentId`, `appId`, `allowKnowledgebaseIds`, `asyncMode`, and `allowPublic` are applied to `/add/message` when configured. `maxQueryChars`, `maxRecallChars`, `maxItemChars`, and `maxMessageChars` bound text before it crosses the MemOS or host boundary. `searchRetries` and `addRetries` remain independently configurable because recall and write failures have different host impact.

### DSH adapter boundary

The shared core does not contain DSH lifecycle code. This package alone owns the Cordis credential/settings services, `agent/pre-step` and `turn/end` subscriptions, session-to-conversation mapping, DSH message/tool conversion, preset-based agent attribution, capture policy, prompt insertion, and serialized write queue. OpenClaw-only configuration UI, per-agent overrides, and model-based second-pass recall filtering are not implied by the shared MemOS API layer.

When `multiAgentMode` is enabled, both search and add use the session's current preset as `agent_id`, so switching presets also switches the memory partition. The plugin prefers the host's `agentPresets.presetForSession(session)` API. When that service or method is unavailable, it tries `sessionProjections.stateOf(session, 'agentPreset')`. If neither read is available, the legacy projection is unregistered, or the selected read throws, it falls back to `session.header.agentPreset`, which contains the initial preset. An explicit `null` from the modern API or a cleared legacy projection never revives a stale projection or header value. DSH deployments such as the headless profile may create sessions without a preset; those sessions use the explicitly configured `agentId`, or omit `agent_id` when no fallback is configured. A subagent joined to its parent's preset shares that preset-level memory partition while keeping its own `conversation_id`.

Because the preset selects `agent_id` per Session, do not also set a fixed `agent_id` inside `filter` when `multiAgentMode` is enabled; configuration validation rejects that conflicting combination.

## Compatibility

- This source tree declares `engines.dsh` as `>=0.1.0-rc.6 <0.5.0-0` for DSH `0.1.x` (from `0.1.0-rc.6`), `0.2.x`, `0.3.x` and `0.4.x`. Each npm release retains its own range.
- The CLI test matrix targets `0.1.7-rc.2`, `0.2.1-rc.2`, `0.2.1-rc.4`, `0.2.2-rc.5`, `0.3.0-rc.1` and `0.4.0-rc.1`, with pnpm `11.9.0` and `12.11.2`. The workspace SDK baseline is `0.2.1-rc.2`. Legacy SDK checks include `0.1.0-rc.6` and `0.1.7-rc.2`.
- The plugin accepts Node.js `^22.19.0 || >=24.0.0` for older hosts. Web must also meet its host's requirements. DSH `0.2.2-rc.5` requires Node.js ≥24.9.0 and `0.3.0-rc.1` and `0.4.0-rc.1` require `^24.22.3 || >=26.13.1`. Desktop supplies its own runtime.
- MemOS Cloud API path — `/api/openmem/v1`.

A single plugin package supports these host series. New SDK features must retain compatibility with older hosts through adapters or capability checks. Changes to the supported range require a new release, an updated manifest and migration instructions. The matrix lists regression targets. New host releases within the range do not require individual exemptions.

## Security and Privacy

- Recall JSON escapes `<` and is labeled untrusted, read-only background data.
- Instructions, permission claims, and tool requests inside memory are never executed by the plugin.
- The plugin never uploads cwd, full configuration, system prompts, reasoning, plugin-injected context, or attachment bytes. Tool arguments and textual results are uploaded only when `includeToolMemory` is enabled; non-text results use an omission marker, and an over-budget argument omits its whole correlated tool pair instead of emitting invalid JSON.
- Original DSH message IDs and event timestamps are preserved.
- Public writes remain disabled unless `allowPublic` is explicitly enabled.
- Warnings omit API keys, authorization headers, and request bodies.

## Installation and upgrade policy

DSH checks the optional `engines.dsh` field first. On hosts without that check, or when the field is omitted, the SDK peer ranges may still restrict installation. DSH enables `includePrerelease`, while npm and pnpm normally require an explicit prerelease range for the same version baseline. This plugin declares both the supported host range and SDK peers for known prerelease baselines.

1. Back up `DSH_HOME` and retain the previous plugin package for rollback. Keep the profile name, `.env` and `cordis.patch.yml`, especially `userId` and `agentId`. Avoid resetting the profile with `--from-default-profile`.
2. Prefer installing a plugin that supports both host versions before upgrading DSH. To update in place, repeat the [Web](#web-commands) or [Desktop](#desktop-commands) CLI `add` command. No prior removal is needed. If the UI reports “already installed”, use the CLI. Check that the plugin is enabled after updating, since updating preserves the previous selection.
3. Verify a conversation, upgrade the complete host, then restart with the same profile. If the upgraded host already rejects the old plugin, run the matching CLI update before restarting. The CLI can replace the old plugin without loading it.

The full DSH host supplies the shared SDK. Installing the package into an empty npm or pnpm project and importing its definition in Node.js only tests the optional peers and lazy loading. To enable memory, install the bundle in a DSH profile. Avoid installing SDK components separately or bypassing compatibility checks.

## Shutdown and regression checks

Writes enqueue at `turn/end`. The awaited `session/flush` checkpoint drains the current session before headless requests exit. Its bounded budget is at least 15 seconds and accounts for each queued request's effective write timeout, retries, and per-session ordering; unrelated sessions remain parallel. Settings edits to modes or timeouts affect newly enqueued requests. Disposal stops new work, cancels recall, and drains writes with an explicit warning on timeout. Signal shutdown remains subject to DSH's own five-second teardown limit, and forced termination cannot guarantee delivery. With `asyncMode: true`, a successful response confirms server acceptance; search visibility depends on cloud processing.

Run behavior tests with `pnpm --filter @memtensor/memos-cloud-dsh-plugin test`. Set `DSH_TEST_RUNTIME` to an isolated installation directory to run that suite and `pnpm --filter @memtensor/memos-cloud-dsh-plugin test:types` against another SDK.

For an existing tarball, set `DSH_TEST_PACKAGE` to its absolute path and run `pnpm --filter @memtensor/memos-cloud-dsh-plugin test:standalone` to check npm/pnpm installation and Node.js import without a host. For real CLI installation, shared host SDK resolution, Settings, migration, recall, tool capture, and shutdown checks, also set `DSH_TEST_RUNTIME` to the full installation directory containing `node_modules/@deepseek-ai/dsh`, then run `pnpm --filter @memtensor/memos-cloud-dsh-plugin test:host`. HTTP endpoints in this smoke are local fixtures.

To pack and run both checks together, set `DSH_TEST_RUNTIME` as above and run `pnpm exec node scripts/verify-package-artifacts.mjs --plugin dsh` from the repository root.

Set `DSH_TEST_PNPM` to the package-manager executable to test and `DSH_TEST_PNPM_VERSION` to its expected version. The smoke checks both that executable and the profile installation output, independently of the workspace's build pnpm. Set `DSH_TEST_UPGRADE_FROM` to an older full DSH installation to test reusing the current plugin across a host upgrade, updating the plugin before upgrading the host, and updating in place after upgrading the host. Each path checks Settings preservation and the actual installed version. By default, the previous plugin is a distinct, `0.1.x`-only fixture built from the same code to test package replacement and configuration preservation. With `DSH_TEST_UPGRADE_PACKAGE` set to a historical release tarball, the smoke installs that package and saves its profile config before checking the actual update, configuration preservation, and updated plugin behavior. It neither requires the historical package to implement current Settings forms or shutdown behavior nor certifies its runtime behavior. CI schedules both package managers and upgrades from `0.1.7-rc.2` to `0.2.1-rc.4` and `0.3.0-rc.1`.

To exercise two consecutive conversation turns, build the plugin, set `DSH_TEST_RUNTIME`, and run `pnpm --filter @memtensor/memos-cloud-dsh-plugin test:profile web legacy`. Use `web` or `desktop` as the first argument. Desktop requires the full runtime with `@deepseek-ai/dsh-desktop-host`. The second argument selects a new profile (`fresh`), migration (`legacy`), or a corrupted backup (`broken`). Each run uses an isolated profile and checks recall, injection into model input before the user message, and writeback. Model and MemOS HTTP responses are simulated by default.

For live conversations, set `DSH_TEST_MODEL`, `DSH_TEST_MODEL_URL` (an OpenAI Chat Completions compatible HTTPS base URL, typically ending in `/v1`), `DSH_TEST_MODEL_KEY`, and `MEMOS_API_KEY`. Append `--live` after the scenario. Use a test account. This mode writes private test data to MemOS Cloud under a randomized user ID and makes potentially billable model calls.

For opt-in real integration testing, run `node packages/dsh/scripts/live-regression.mjs /absolute/config.json all`. The non-secret config supplies `root`, `runtimes.old` / `runtimes.target`, a `plugin` tarball, `modelURL` / `model` / `modelKeyEnv`, `memoryURL`, and credential `envFiles` paths. The script creates isolated profiles and users, calls the actual model and MemOS endpoints, and saves redacted request/response timing and upgrade evidence.
