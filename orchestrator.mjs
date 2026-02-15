import { createInterface } from 'readline'
import { readFileSync } from 'fs'
import { c } from './colors.mjs'
import createAgent from './agent.mjs'

// --- Orchestrator ---

const MAX_TURNS = 6

const c1Prompt = readFileSync(new URL('./prompts/c1.txt', import.meta.url), 'utf8')
const c2Prompt = readFileSync(new URL('./prompts/c2.txt', import.meta.url), 'utf8')

const c1 = createAgent('C1', c.purple, c1Prompt)
const c2 = createAgent('C2', c.teal, c2Prompt)

let activeAgent = null

const lineQueue = []
let lineWaiter = null

const nextLine = () => new Promise(resolve => {
  if (lineQueue.length) return resolve(lineQueue.shift())
  lineWaiter = resolve
})

const run = async () => {
  await Promise.all([c1.ready(), c2.ready()])
  console.log(`\n${c.green('Both agents ready.')} Type a prompt to start.\n`)

  const input = createInterface({ input: process.stdin })
  input.on('line', line => {
    if (lineWaiter) {
      const resolve = lineWaiter
      lineWaiter = null
      resolve(line)
    } else {
      lineQueue.push(line)
    }
  })

  const runTurn = async (agent, msg) => {
    activeAgent = agent
    let result = await agent.turn(msg)
    let fullText = result.text

    while (result.interrupted) {
      const followUp = await nextLine()
      result = await agent.turn(followUp)
      fullText += `\n[user interjected: ${followUp}]\n` + result.text
    }

    return { text: fullText, yieldToUser: result.yieldToUser }
  }

  while (true) {
    const userPrompt = await nextLine()
    let lastC1 = ''
    let lastC2 = ''

    const c1Result = await runTurn(c1, userPrompt)
    lastC1 = c1Result.text

    for (let turn = 0; turn < MAX_TURNS; turn++) {
      const c2Prefix = turn === 0 ? `User prompt: ${userPrompt}\n\nC1's response:\n\n` : ''
      const c2Result = await runTurn(c2, `${c2Prefix}${lastC1}`)
      lastC2 = c2Result.text

      if (c2Result.yieldToUser) {
        lineQueue.length = 0;
        break
      }

      const c1Reply = await runTurn(c1, lastC2)
      lastC1 = c1Reply.text
    }
    console.log(c.dim('Waiting for user input...'))
    activeAgent = null
  }
}

let lastSigint = 0

const handleSigint = () => {
  const now = Date.now()
  if (now - lastSigint < 1000) {
    try { process.kill(-c1.process.pid, 'SIGKILL') } catch {}
    try { process.kill(-c2.process.pid, 'SIGKILL') } catch {}
    process.exit(0)
  }
  lastSigint = now

  if (activeAgent) {
    activeAgent.interrupt()
    lineQueue.length = 0
  }
  console.log(`\n${c.dim('Double Ctrl+C to quit.')}`)
}

process.on('SIGINT', handleSigint)

run()
