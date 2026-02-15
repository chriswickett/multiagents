import { spawn } from 'child_process'
import { createInterface } from 'readline'
import { randomUUID } from 'crypto'
import { c, clear, summarise } from './colors.mjs'

const createAgent = (name, color, systemPrompt) => {
  const agent = spawn('claude', [
    '-p',
    '--verbose',
    '--input-format', 'stream-json',
    '--output-format', 'stream-json',
    '--include-partial-messages',
    '--system-prompt', systemPrompt,
    '--allowedTools', 'Read Glob Grep',
  ], {
    env: { ...process.env, CLAUDECODE: undefined },
    stdio: ['pipe', 'pipe', 'pipe'],
    detached: true,
  })

  const state = {
    ready: false,
    tool: null,
    toolInput: '',
    toolSummary: '',
    turnText: '',
    resolveReady: null,
    resolveTurn: null,
    rejectPending: null,
    interrupted: false,
    yieldToUser: false,
  }

  const send = content => {
    agent.stdin.write(JSON.stringify({
      type: 'user',
      message: { role: 'user', content }
    }) + '\n')
  }

  const handleStreamEvent = e => {
    if (e.type === 'content_block_start') {
      const b = e.content_block
      if (b?.type === 'thinking') process.stdout.write(`\n${color(`[${name} thinking]`)} `)
      if (b?.type === 'tool_use') {
        state.tool = b.name
        state.toolInput = ''
      }
    }

    if (e.type === 'content_block_delta') {
      const d = e.delta
      if (d.type === 'thinking_delta') process.stdout.write(c.dim(d.thinking))
      if (d.type === 'text_delta') {
        process.stdout.write(color(d.text))
        state.turnText += d.text
      }
      if (d.type === 'input_json_delta') state.toolInput += d.partial_json
    }

    if (e.type === 'content_block_stop') {
      if (state.tool) {
        if (state.toolInput) {
          state.toolSummary = summarise(state.toolInput)
          process.stdout.write(`\n${c.orange('●')} ${state.tool} ${state.toolSummary}`)
        }
      }
    }
  }

  const handleEvent = event => {
    if (!state.ready) {
      if (event.type === 'result') {
        clear()
        console.log(`${c.green('●')} ${color(name)} ready`)
        state.ready = true
        if (state.resolveReady) state.resolveReady()
      }
      return
    }

    if (event.type === 'system' || event.type === 'assistant') return

    if (event.type === 'stream_event') {
      handleStreamEvent(event.event)
      return
    }

    if (event.type === 'result') {
      const text = state.turnText
      const interrupted = state.interrupted
      const lastLine = text.trim().split('\n').filter(l => l.trim()).pop() || ''
      const yieldToUser = state.yieldToUser || /^@user\b/i.test(lastLine.trim())
      state.turnText = ''
      state.interrupted = false
      state.yieldToUser = false
      const label = interrupted ? 'interrupted' : 'done'
      console.log(`\n${color(`[${name} ${label}]`)} ${c.dim(`$${event.total_cost_usd?.toFixed(4) || '?'}`)}\n`)
      if (state.resolveTurn) {
        state.resolveTurn({ text, interrupted, yieldToUser })
        state.resolveTurn = null
      }
      return
    }

    if (event.type === 'user') {
      // Check for interrupt marker
      const content = event.message?.content
      if (Array.isArray(content) && content.some(b => b.type === 'text' && b.text?.includes('[Request interrupted'))) {
        state.interrupted = true
      }
      if (state.tool) {
        clear()
        process.stdout.write(`${c.green('●')} ${state.tool} ${state.toolSummary}\n`)
        state.tool = null
        state.toolSummary = ''
      }
      return
    }

    console.log(`\n${c.orange(`[${name}]`)} unrecognised event: ${JSON.stringify(event)}`)
  }

  const handleLine = line => {
    try { handleEvent(JSON.parse(line)) } catch {}
  }

  const handleExit = code => {
    console.log(c.dim(`${name} exited (${code})`))
  }

  createInterface({ input: agent.stdout }).on('line', handleLine)
  agent.stderr.on('data', () => {})
  agent.on('exit', handleExit)

  // Bootstrap
  process.stdout.write(c.orange(`Starting ${name}...`))
  send('Reply with exactly "ok" and nothing else.')

  const ready = () => new Promise((resolve, reject) => {
    if (state.ready) return resolve()
    state.resolveReady = resolve
    state.rejectPending = reject
  })

  const turn = msg => {
    state.interrupted = false   // clear stale flag from previous turn
    state.yieldToUser = false
    console.log(`${color(`--- ${name} ---`)}`)
    send(msg)
    return new Promise((resolve, reject) => {
      state.resolveTurn = resolve
      state.rejectPending = reject
    })
  }

  const interrupt = () => {
    state.interrupted = true    // set immediately — don't rely on event ordering
    agent.stdin.write(JSON.stringify({
      type: 'control_request',
      request_id: randomUUID(),
      request: { subtype: 'interrupt' }
    }) + '\n')
  }

  return { turn, ready, interrupt, process: agent }
}

export default createAgent
