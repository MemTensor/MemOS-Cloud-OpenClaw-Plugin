// Run a built plugin through the Web or Desktop Session Controller, including
// its real loader, settings, AgentLoop, model adapter and Session flush.
// Usage: DSH_TEST_RUNTIME=... node scripts/profile-smoke.mjs web [fresh|legacy|broken] [--live]
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'

const [surface, scenario = 'fresh', flag] = process.argv.slice(2)
assert.ok(['web', 'desktop'].includes(surface))
assert.ok(['fresh', 'legacy', 'broken'].includes(scenario))
assert.ok(flag === undefined || flag === '--live')
const live = flag === '--live'
const source = resolve(dirname(fileURLToPath(import.meta.url)), '..')
assert.ok(process.env.DSH_TEST_RUNTIME, 'Set DSH_TEST_RUNTIME to the selected DSH installation')
const host = resolve(process.env.DSH_TEST_RUNTIME, 'node_modules', '@deepseek-ai')
const sdk = (name, file = 'index.js') => import(pathToFileURL(join(host, 'dsh' + name, 'lib', file)))
const installAnchor = join(host, 'dsh', 'package.json')
const version = JSON.parse(readFileSync(installAnchor)).version
const plugin = JSON.parse(readFileSync(join(source, 'package.json')))
const model = live ? process.env.DSH_TEST_MODEL : 'fixture-model'
const modelURL = live ? process.env.DSH_TEST_MODEL_URL?.replace(/\/+$/, '') : 'https://model.invalid/v1'
const memoryURL = live ? 'https://memos.memtensor.cn/api/openmem/v1' : 'https://memory.invalid'
const modelKey = live ? process.env.DSH_TEST_MODEL_KEY : 'fixture-model-key'
const memoryKey = live ? process.env.MEMOS_API_KEY : 'fixture-memory-key'
assert.ok(model && modelKey && modelURL && memoryKey, 'Live tests require DSH_TEST_MODEL, DSH_TEST_MODEL_URL, DSH_TEST_MODEL_KEY and MEMOS_API_KEY')
if (live) assert.equal(new URL(modelURL).protocol, 'https:', 'Use an HTTPS model endpoint')
const id = randomUUID()
const user = 'profile-' + id
const expectedUser = scenario === 'legacy' ? 'migrated-' + id : user
const word = 'PINE-' + randomUUID().slice(0, 8)
const fact = `The verification word for test ${id} is ${word}.`
const prompt = `What is the verification word for test ${id}? Use recalled memory only. Reply with just the word. Do not use tools.`
const root = mkdtempSync(join(tmpdir(), 'memos profile-'))
const home = join(root, 'home')
const dir = join(home, 'profiles', surface)
const cwd = process.cwd()
const fetchRemote = globalThis.fetch
const trace = []
const timeout = setTimeout(() => { console.error('Profile conversation timed out'); process.exit(1) }, live ? 240000 : 45000)

async function seed() {
  const request = async (endpoint, data) => {
    const response = await fetchRemote(memoryURL + endpoint, {
      method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { Authorization: 'Token ' + memoryKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: expectedUser, ...data }),
    })
    assert.ok(response.ok, `MemOS seed failed with HTTP ${response.status}`)
    const result = await response.json()
    assert.ok([0, '0', 200, '200'].includes(result.code))
    return result.data
  }
  await request('/add/message', { conversation_id: id, source: 'DSH', async_mode: true, allow_public: false,
    messages: [{ role: 'user', content: fact }], tags: ['dsh-profile-regression'] })
  for (let attempt = 0; attempt < 15; ++attempt) {
    const data = await request('/search/memory', { query: prompt, memory_limit_number: 25, relativity: 0 })
    if (JSON.stringify(data)?.includes(word)) return
    await pause(3000)
  }
  assert.fail('Seed was not indexed')
}

// Only synthetic prompts are used. Keep credentials and request bodies out of logs.
globalThis.fetch = async (input, init) => {
  const url = String(input.url ?? input)
  const operation = url === memoryURL + '/search/memory' ? 'search'
    : url === memoryURL + '/add/message' ? 'add'
    : url === modelURL + '/chat/completions' ? 'model' : undefined
  if (!operation) throw new Error('Unexpected request outside the profile fixture')
  const body = JSON.parse(init?.body ?? await input.clone().text())
  const call = { operation, body }
  trace.push(call)
  if (live) {
    const response = await fetchRemote(input, init)
    if (operation === 'add') call.confirmed = response.ok && [0, '0', 200, '200'].includes((await response.clone().json()).code)
    return response
  }
  if (operation === 'search') return Response.json({ code: 0, data: { memory_detail_list: [{ memory_value: fact }] } })
  if (operation === 'add') return Response.json({ code: 0, data: { success: true } })
  const answer = JSON.stringify(body.messages).match(/PINE-[0-9a-f]{8}/)?.[0] ?? 'UNKNOWN'
  const chunk = { id, object: 'chat.completion.chunk', created: 1, model }
  const frames = [
    { ...chunk, choices: [{ index: 0, delta: { role: 'assistant', content: answer }, finish_reason: null }] },
    { ...chunk, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } },
  ]
  return new Response(frames.map(frame => 'data: ' + JSON.stringify(frame) + '\n\n').join('') + 'data: [DONE]\n\n',
    { headers: { 'Content-Type': 'text/event-stream' } })
}

function prepare() {
  // Keep all DSH state outside the developer's profile. Only the two runtime
  // dependencies are linked. The SDK must resolve through the selected host.
  const pkg = join(dir, 'node_modules', plugin.name)
  mkdirSync(join(pkg, 'lib'), { recursive: true })
  for (const file of ['package.json', 'cordis.patch.yml', 'lib/index.js']) copyFileSync(join(source, file), join(pkg, file))
  for (const dep of Object.keys(plugin.dependencies)) {
    const link = join(dir, 'node_modules', dep)
    mkdirSync(dirname(link), { recursive: true })
    symlinkSync(realpathSync(join(source, 'node_modules', dep)), link, 'junction')
  }
  const bundles = ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app']
  if (surface === 'desktop') {
    assert.ok(existsSync(join(host, 'dsh-desktop-host', 'cordis.patch.yml')), 'Desktop requires the installed Desktop runtime')
    bundles.push('@deepseek-ai/dsh-desktop-host')
  }
  bundles.push(plugin.name)
  writeFileSync(join(dir, 'package.json'), JSON.stringify({
    name: 'dsh-profile-' + surface, private: true, dependencies: { [plugin.name]: plugin.version }, dsh: { profile: { bundles } },
  }))
  const patch = [
    { id: 'agent-default-model', config: { provider: 'fixture', model } },
    { id: 'llm-pi-ai', config: { providers: { fixture: { apiKeyEnv: 'DSH_TEST_MODEL_KEY', api: 'openai-completions',
      baseURL: modelURL, defaultContextWindow: 128000, defaultMaxTokens: 1024, models: [{ id: model, reasoningEfforts: false }] } } } },
    { id: 'session-title-llm', disabled: true },
    { id: 'web-runtime', config: { printUrl: false, openBrowser: false } },
    { id: 'memos-cloud', config: { baseURL: memoryURL, recallGlobal: true, relativity: 0, searchRetries: 0 } },
  ]
  if (surface === 'desktop') {
    for (const id of ['desktop-product-telemetry', 'product-analytics', 'remote-config']) patch.push({ id, disabled: true })
  }
  writeFileSync(join(dir, 'cordis.patch.yml'), JSON.stringify(patch))
  if (scenario === 'legacy') {
    const saved = JSON.stringify({ apiKeyEnv: 'MEMOS_API_KEY', userId: expectedUser })
    for (const path of [home, dir]) writeFileSync(join(path, 'memos-cloud.legacy.json'), saved)
    writeFileSync(join(home, 'settings.yaml.imported'), '{}\n')
  }
  if (scenario === 'broken') writeFileSync(join(dir, 'memos-cloud.legacy.json'), '{"userId":"stale"')
}

let shutdown
try {
  prepare()
  process.chdir(root)
  Object.assign(process.env, { DSH_HOME: home, HOME: root, USERPROFILE: root, DSH_TELEMETRY_DISABLED: '1' })
  // Older Chokidar can wait forever for a native watcher on a sandboxed filesystem.
  process.env.CHOKIDAR_USEPOLLING ??= '1'
  if (live) await seed()
  const { createLaunchEnvironmentSnapshot } = await sdk('-launch-environment')
  const { runProfile } = await sdk('', 'profile-boot.js')
  const environment = createLaunchEnvironmentSnapshot([{ source: 'user-env', values: {
    MEMOS_USER_ID: user, MEMOS_API_KEY: memoryKey, DSH_TEST_MODEL_KEY: modelKey,
  } }])
  const options = { profile: surface, environment, patchFiles: [], args: ['--no-open', '--host', '127.0.0.1', '--port', '0'] }
  if (surface === 'desktop') {
    const { loadProfileDirectory } = await sdk('-app-boot')
    options.resolvedProfile = { profile: loadProfileDirectory('dsh', dir, installAnchor), installAnchor }
  }
  const app = await runProfile(options)
  shutdown = app.shutdown
  const controller = app.ctx.get('sessionController')
  const { sessionId } = await controller.create({ cwd: process.cwd(), agentPreset: 'standard' })
  const agent = app.ctx.get('agents').get(sessionId)
  for (let round = 1; round <= 2; ++round) {
    const text = `Round ${round}. ${prompt}`
    const start = agent.session.seq
    trace.length = 0
    await controller.prompt({ sessionId, requestId: randomUUID(), mode: 'followup', content: [{ type: 'text', text }] }, new AbortController().signal)
    await agent.whenIdle()
    await app.ctx.get('sessions').flush(agent.session)
    const events = agent.session.snapshotEvents().filter(event => event.seq >= start)
    assert.equal(events.find(event => event.type === 'turn/end')?.data.reason.kind, 'completed')
    const messages = events.filter(event => event.type === 'user/message').map(event => event.data)
    const recall = messages.filter(message => message.source.kind === 'plugin:memos-cloud')
    assert.equal(recall.length, 1)
    assert.ok(JSON.stringify(recall[0].content).includes(word))
    assert.ok(messages.indexOf(recall[0]) < messages.findIndex(message => message.source.kind === 'user'))
    assert.deepEqual(trace.map(call => call.operation), ['search', 'model', 'add'])
    const [search, modelCall, add] = trace
    assert.equal(search.body.user_id, expectedUser)
    assert.equal(add.body.user_id, expectedUser)
    assert.equal(search.body.query, text)
    const modelInput = JSON.stringify(modelCall.body.messages)
    const previousPrompt = round > 1 ? modelInput.lastIndexOf(`Round ${round - 1}. ${prompt}`) : -1
    const recallStart = modelInput.lastIndexOf('<memos-recall>')
    const recallEnd = modelInput.indexOf('</memos-recall>', recallStart)
    assert.ok(recallStart > previousPrompt && recallEnd > recallStart && recallEnd < modelInput.lastIndexOf(text),
      'The model must receive this turn’s recall before the current prompt')
    assert.ok(modelInput.slice(recallStart, recallEnd).includes(word))
    assert.deepEqual(add.body.messages.map(message => message.role), ['user', 'assistant'])
    assert.equal(add.body.messages[0].content, text)
    assert.ok(add.body.messages[1].content.includes(word))
    assert.ok(!JSON.stringify(add.body.messages).includes('<memos-recall>'))
    if (live) assert.equal(add.confirmed, true)
  }
  assert.equal(existsSync(join(dir, 'memos-cloud.migration.json')), scenario === 'legacy')
  console.log(JSON.stringify({ version, surface, scenario, live, rounds: 2, passed: true }))
} finally {
  try { await shutdown?.shutdown(0) } finally {
    clearTimeout(timeout)
    globalThis.fetch = fetchRemote
    process.chdir(cwd)
    rmSync(root, { recursive: true, force: true, maxRetries: 3 })
  }
}
