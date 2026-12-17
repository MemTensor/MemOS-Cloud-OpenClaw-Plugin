import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { SESSION_FORMAT_VERSION, SessionId, type Session, type SessionHeader } from '@deepseek-ai/dsh-session'

// Resolve optional SDK packages from the same host selected by vitest.config.ts.
const runtime = process.env.DSH_TEST_RUNTIME
const host = createRequire(runtime ? resolve(runtime, 'package.json') : import.meta.url)
const sdk = host('@deepseek-ai/dsh-session')

export const createSession = (idText: string, options: { subagent?: boolean; agentPreset?: string } = {}): Session => {
  const id = SessionId(idText)
  const header: SessionHeader = {
    version: SESSION_FORMAT_VERSION,
    id,
    createdAt: 1000,
    isSeeded: false,
    ...(options.subagent ? { origin: 'subagent' as const, delegationDepth: 1 } : {}),
    ...(options.agentPreset === undefined ? {} : { agentPreset: options.agentPreset }),
  }
  if (sdk.Session?.create) return sdk.Session.create(id, undefined, header)

  // Newer DSH separates session events, storage, and the in-memory data provider.
  const { Session } = host('@deepseek-ai/dsh-session-store')
  const { ArraySessionData, SessionDataService } = host('@deepseek-ai/dsh-session-data')
  const log = sdk.checkSessionLog(id, header, undefined, undefined, 'snapshot')
  const data = new ArraySessionData(log, new SessionDataService(new Context()))
  return Session.fromData(data, { mode: 'create' })
}
