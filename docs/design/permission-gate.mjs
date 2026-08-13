/**
 * Permission gate. Spec: docs/design/permission-gate.md
 * Contract: docs/adr/002-modules.md §9
 */

export const PERMISSION_POLICIES = ['always', 'never', 'confirm_risky']
export const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000

const READ_TOOLS = new Set(['read', 'list', 'glob', 'grep', 'search'])
const WRITE_TOOLS = new Set(['write', 'edit', 'delete', 'remove', 'move', 'rename'])
const EXEC_TOOLS = new Set(['bash', 'shell', 'exec', 'run'])
const READ_HINT = /\b(get|list|read|search|find|query|show|describe)\b/i
const WRITE_HINT = /\b(write|edit|create|delete|update|send|post|put|patch|remove|run|exec)\b/i

export function classifyTool(toolName) {
  const name = String(toolName || '')
  const bare = name.includes(':') ? name.slice(name.lastIndexOf(':') + 1) : name
  const mcp = name.startsWith('mcp:') || name.includes('/')

  if (READ_TOOLS.has(bare.toLowerCase())) return { risk: 'low', kind: mcp ? 'mcp_read' : 'read' }
  if (WRITE_TOOLS.has(bare.toLowerCase())) return { risk: 'high', kind: mcp ? 'mcp_write' : 'write' }
  if (EXEC_TOOLS.has(bare.toLowerCase())) return { risk: 'high', kind: 'exec' }
  if (/^(fetch|http|web|browser|network)/i.test(bare)) return { risk: 'high', kind: 'network' }

  if (mcp) {
    if (READ_HINT.test(bare) && !WRITE_HINT.test(bare)) return { risk: 'low', kind: 'mcp_read' }
    return { risk: 'high', kind: 'mcp_write' }
  }
  return { risk: 'medium', kind: 'unknown' }
}

function pathFromArgs(args) {
  if (!args || typeof args !== 'object') return null
  for (const key of ['path', 'file', 'filepath', 'target']) {
    if (typeof args[key] === 'string') return args[key]
  }
  return null
}

export function createPermissionGate(options = {}) {
  const policy = options.policy ?? 'confirm_risky'
  if (!PERMISSION_POLICIES.includes(policy)) throw new Error(`unknown policy: ${policy}`)
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const now = options.now ?? (() => Date.now())
  const bus = options.bus
  const pending = new Map()
  const finished = new Map()
  const sessionAllow = new Map()
  const permanent = []

  function publish(type, sessionId, payload, causeSeq) {
    if (!bus) return
    bus.publish({
      sessionId,
      type,
      source: type === 'permission.requested' ? 'environment' : 'user',
      payload,
      ...(causeSeq != null ? { causeSeq } : {}),
    })
  }

  function matchesMemory(list, req) {
    const path = pathFromArgs(req.args)
    return list.some((rule) => {
      if (rule.toolName && rule.toolName !== req.toolName) return false
      if (rule.pathPrefix && !(path && path.startsWith(rule.pathPrefix))) return false
      return true
    })
  }

  function finish(record, decision, type) {
    if (record.state !== 'requested') return
    record.state = type === 'permission.timed_out' ? 'timed_out' : decision === 'deny' ? 'denied' : 'granted'
    record.decision = decision
    if (record.timer) clearTimeout(record.timer)
    publish(type, record.req.sessionId, { requestId: record.req.id, decision, risk: record.risk }, record.seq)
    record.resolvePromise(decision)
    pending.delete(record.req.id)
    finished.set(record.req.id, record)
  }

  function armTimer(record) {
    const wait = Math.max(0, record.expiresAt - now())
    record.timer = setTimeout(() => finish(record, 'deny', 'permission.timed_out'), wait)
    if (record.timer.unref) record.timer.unref()
  }

  function autoDecision(req, risk) {
    if (policy === 'always') return 'allow'
    if (policy === 'never') return 'deny'
    if (matchesMemory(permanent, req)) return 'allow'
    const sessionRules = sessionAllow.get(req.sessionId) ?? []
    if (matchesMemory(sessionRules, req)) return 'allow_session'
    if (risk === 'low') return 'allow'
    return null
  }

  function openRequest(req, restored) {
    const { risk, kind } = classifyTool(req.toolName)
    const auto = autoDecision(req, risk)
    const record = {
      req,
      risk,
      kind,
      state: 'requested',
      expiresAt: restored?.expiresAt ?? now() + timeoutMs,
      seq: undefined,
      timer: null,
    }
    record.promise = new Promise((resolve) => {
      record.resolvePromise = resolve
    })

    if (auto) {
      record.state = auto === 'deny' ? 'denied' : 'granted'
      record.decision = auto
      publish(
        auto === 'deny' ? 'permission.denied' : 'permission.granted',
        req.sessionId,
        { requestId: req.id, decision: auto, risk, kind, automatic: true },
      )
      finished.set(req.id, record)
      queueMicrotask(() => record.resolvePromise(auto))
      return record.promise
    }

    if (now() >= record.expiresAt) {
      record.state = 'timed_out'
      record.decision = 'deny'
      publish('permission.timed_out', req.sessionId, { requestId: req.id, decision: 'deny', risk })
      finished.set(req.id, record)
      queueMicrotask(() => record.resolvePromise('deny'))
      return record.promise
    }

    pending.set(req.id, record)
    const published = bus
      ? bus.publish({
          sessionId: req.sessionId,
          type: 'permission.requested',
          source: 'environment',
          payload: {
            requestId: req.id,
            toolName: req.toolName,
            risk,
            kind,
            reason: req.reason,
            // args omitted: keep secrets / paths off the bus by default
          },
        })
      : null
    record.seq = published?.seq
    armTimer(record)
    return record.promise
  }

  return {
    request(req) {
      if (!req?.id || !req.sessionId || !req.toolName) throw new Error('invalid permission request')
      const existing = pending.get(req.id)
      if (existing) return existing.promise
      const done = finished.get(req.id)
      if (done) return done.promise
      return openRequest(req)
    },

    resolve(id, decision) {
      if (!['allow', 'deny', 'allow_session'].includes(decision)) {
        throw new Error(`unknown decision: ${decision}`)
      }
      const record = pending.get(id)
      if (!record) return
      if (decision === 'allow_session') {
        const list = sessionAllow.get(record.req.sessionId) ?? []
        list.push({ toolName: record.req.toolName })
        sessionAllow.set(record.req.sessionId, list)
      }
      finish(record, decision, decision === 'deny' ? 'permission.denied' : 'permission.granted')
    },

    remember(rule) {
      permanent.push(rule)
    },

    restore(records) {
      for (const saved of records) {
        openRequest(saved.req, saved)
      }
    },

    getPending() {
      return [...pending.values()].map((record) => ({
        id: record.req.id,
        sessionId: record.req.sessionId,
        toolName: record.req.toolName,
        risk: record.risk,
        kind: record.kind,
        state: record.state,
        expiresAt: record.expiresAt,
      }))
    },
  }
}
