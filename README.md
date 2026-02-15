# multiagents

A proof of concept that orchestrates two Claude Code instances into a discussion loop.

## Getting started

```bash
pnpm install
node orchestrator.mjs
```

Both agents will boot up (takes a few seconds). Once you see "Both agents ready", type a prompt.

## Interaction

You type a prompt, then two agents — C1 and C2 — discuss it in a back-and-forth loop. C1 generates ideas and C2 pushes back on them, checking for best practices and poking holes. When C2 decides the discussion has reached a useful point, it yields control back to you and you can type another prompt.

You can interrupt the active agent at any time with `Ctrl+C`. Double `Ctrl+C` to quit.

## Customising the agents

Agent prompts live in `prompts/c1.txt` and `prompts/c2.txt`. Edit these to reshape how the agents behave — their tone, expertise, how critical or agreeable they are, what they focus on.

`MAX_TURNS` in `orchestrator.mjs` caps how many rounds the agents go before stopping. C2 can end the loop early by yielding back to you.
