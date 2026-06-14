# memo2task

Write a memo, an AI turns it into a task, and you get notified when its time comes.

A minimal demo of what you can build with the Cloudflare Agents SDK.

## How it works (just three Agents SDK features)

| Feature    | API                            | Role                                                    |
| ---------- | ------------------------------ | ------------------------------------------------------- |
| AI         | Workers AI (`this.env.AI.run`) | Turns a memo into a task (title + seconds until notify) |
| State sync | `setState` / `useAgent`        | Keeps the task list in sync between server and browser  |
| Scheduling | `this.schedule()`              | Runs `notify()` automatically after the given delay     |

Flow:

```
Memo ──▶ TaskAgent.addMemo()
            |  1. Workers AI extracts { title, delaySeconds }
            |  2. setState() stores the task (auto-synced to clients)
            +- 3. schedule(delaySeconds, 'notify') reserves the notification
                                |
                  (when the time comes, the SDK wakes the agent)
                                v
                     TaskAgent.notify() ──▶ setState() marks it "notified"
                                |
                  useAgent's onStateUpdate fires on the client
                                v
                        Browser notification shows
```

## Key files

- `src/agents/task.ts` — the Agent (AI parsing, state, scheduling)
- `src/client/tasks.tsx` — the UI; syncs state via `useAgent` and shows notifications

## Develop and deploy

```txt
npm install
npm run dev      # local development
npm run deploy   # deploy to Cloudflare
```

Regenerate types after editing `wrangler.jsonc`:

```txt
npm run cf-typegen
```
