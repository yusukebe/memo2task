import { TaskApp } from './tasks'

function App() {
  return (
    <main>
      <h1>Memo to Task</h1>
      <p className="lead">
        Write a memo, an AI turns it into a task, and you get notified when its time comes. A demo AI agent built with
        the Cloudflare Agents SDK.
      </p>
      <TaskApp />
    </main>
  )
}

export default App
