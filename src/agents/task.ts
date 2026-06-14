import { Agent, callable } from 'agents'
import { generateText, tool, stepCountIs } from 'ai'
import { createWorkersAI } from 'workers-ai-provider'
import { z } from 'zod'

export type Task = {
  id: string
  title: string
  dueAt: number
  notified: boolean
}

export type TaskState = {
  tasks: Task[]
}

export class TaskAgent extends Agent<CloudflareBindings, TaskState> {
  initialState: TaskState = { tasks: [] }

  // Turn a memo into a task (title + when to notify) using AI.
  // `timeZone` is the client's IANA timezone (e.g. "Asia/Tokyo"); the AI
  // reads the real current time through the getCurrentTime tool.
  @callable()
  async addMemo(memo: string, timeZone: string) {
    const { title, notifyAt } = await this.parseMemo(memo, timeZone)

    const id = crypto.randomUUID()
    const dueAt = Date.parse(notifyAt)
    const delaySeconds = Math.max(1, Math.round((dueAt - Date.now()) / 1000))

    // Updating state automatically syncs to every connected client.
    this.setState({
      tasks: [...this.state.tasks, { id, title, dueAt, notified: false }]
    })

    // Schedule notify() to run at the resolved time.
    await this.schedule(delaySeconds, 'notify', { id })
  }

  // Called automatically by the Agents SDK at the scheduled time.
  async notify(payload: { id: string }) {
    this.setState({
      tasks: this.state.tasks.map((t) => (t.id === payload.id ? { ...t, notified: true } : t))
    })
  }

  // Remove one task and cancel its pending notification.
  @callable()
  async removeTask(id: string) {
    for (const s of await this.listSchedules()) {
      if ((s.payload as { id?: string })?.id === id) await this.cancelSchedule(s.id)
    }
    this.setState({ tasks: this.state.tasks.filter((t) => t.id !== id) })
  }

  @callable()
  clear() {
    this.setState({ tasks: [] })
  }

  // Parse the memo with Workers AI. The current time is given in the prompt, and
  // the model submits its result through a single createTask tool (one inference).
  private async parseMemo(memo: string, timeZone: string): Promise<{ title: string; notifyAt: string }> {
    const workersai = createWorkersAI({ binding: this.env.AI })

    let result: { title: string; notifyAt: string } | undefined

    await generateText({
      model: workersai('@cf/qwen/qwen3-30b-a3b-fp8'),
      tools: {
        createTask: tool({
          description: 'Submit the final task with its title and notify time.',
          inputSchema: z.object({
            title: z.string().describe('The task title'),
            notifyAt: z.string().describe('ISO 8601 time to notify, with UTC offset')
          }),
          execute: (task) => {
            result = task
            return { ok: true }
          }
        })
      },
      stopWhen: stepCountIs(2),
      system:
        'You convert a short memo into a task by calling createTask. ' +
        'The title must be a concise action phrased in the same language as the memo, ' +
        'with the time expression and casual filler removed ' +
        '(e.g. "I want to leave for the gym at 9pm" -> "Leave for the gym"). ' +
        'For relative times add to the current time (e.g. "in 5 minutes"). ' +
        'For absolute times use that clock time today, or the next day if it already passed. ' +
        'If no time is given, notify 10 seconds from now.',
      prompt: `The current time is ${currentTimeInZone(timeZone)}.\nMemo: ${memo}`
    })

    if (!result) throw new Error('The AI did not produce a task')
    return result
  }
}

// Current time in the given IANA timezone as an ISO 8601 string with offset,
// e.g. "2026-06-14T20:00:00+09:00".
function currentTimeInZone(timeZone: string): string {
  const now = new Date()
  // "sv-SE" formats as "2026-06-14 20:00:00"; swap the space for "T".
  const local = now.toLocaleString('sv-SE', { timeZone }).replace(' ', 'T')
  // "longOffset" yields e.g. "GMT+09:00"; keep just the "+09:00".
  const offset =
    now.toLocaleString('en-US', { timeZone, timeZoneName: 'longOffset' }).match(/[+-]\d{2}:\d{2}/)?.[0] ?? 'Z'
  return `${local}${offset}`
}
