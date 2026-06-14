import { useEffect, useRef, useState } from 'react'
import { useAgent } from 'agents/react'
import type { TaskAgent, TaskState, Task } from '../agents/task'

export function TaskApp() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [memo, setMemo] = useState('')
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(Date.now())
  const alerted = useRef<Set<string>>(new Set())

  // Tick every second so the countdown re-renders
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const agent = useAgent<TaskAgent, TaskState>({
    agent: 'TaskAgent',
    onStateUpdate: (state) => {
      // Fire a browser notification the moment a task becomes "notified"
      for (const t of state.tasks) {
        if (t.notified && !alerted.current.has(t.id)) {
          alerted.current.add(t.id)
          fireNotification(t.title)
        }
      }
      setTasks(state.tasks)
    }
  })

  const submit = async () => {
    if (!memo.trim() || busy) return
    setBusy(true)
    if ('Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission()
    }
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    try {
      await agent.stub.addMemo(memo, timeZone)
      setMemo('')
    } catch (err) {
      console.error(err)
      alert(`Failed to create task: ${err}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="composer">
        <textarea
          value={memo}
          placeholder="e.g. Make coffee in 10 seconds"
          onChange={(e) => setMemo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit()
          }}
        />
        <button onClick={submit} disabled={busy}>
          {busy ? 'Converting...' : 'Create task'}
        </button>
      </div>

      <ul className="tasks">
        {tasks.map((t) => (
          <li key={t.id} className={t.notified ? 'done' : ''}>
            <span className="title">{t.title}</span>
            <span className="status">{statusLabel(t, now)}</span>
            <button className="remove" aria-label="Remove task" onClick={() => agent.stub.removeTask(t.id)}>
              ×
            </button>
          </li>
        ))}
      </ul>

      {tasks.length > 0 && (
        <button className="clear" onClick={() => agent.stub.clear()}>
          Clear all
        </button>
      )}
    </div>
  )
}

function statusLabel(task: Task, now: number): string {
  if (task.notified) return 'Notified'
  const remain = Math.max(0, Math.ceil((task.dueAt - now) / 1000))
  return `in ${formatRemain(remain)}`
}

function formatRemain(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60

  const parts: string[] = []
  if (h > 0) parts.push(`${h}h`)
  if (m > 0) parts.push(`${m}m`)
  parts.push(`${s}s`)
  return parts.join(' ')
}

function fireNotification(title: string) {
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification("It's time", { body: title })
  } else {
    alert(`It's time: ${title}`)
  }
}
