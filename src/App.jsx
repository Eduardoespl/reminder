import { useState, useEffect } from 'react'
import {
  collection,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
} from 'firebase/firestore'
import { db } from './firebase'
import './App.css'

// Colección en Firestore donde viven todas las tareas.
const tasksCol = collection(db, 'tasks')

// Calcula cuántos días faltan (o han pasado) para la fecha de entrega.
function daysUntil(dateStr) {
  if (!dateStr) return null
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const due = new Date(dateStr + 'T00:00:00')
  const diffMs = due.getTime() - today.getTime()
  return Math.round(diffMs / (1000 * 60 * 60 * 24))
}

// Nivel de urgencia según los días restantes.
function urgencyLevel(dateStr) {
  const d = daysUntil(dateStr)
  if (d === null) return 'none'
  if (d < 0) return 'overdue'   // ya venció
  if (d <= 2) return 'urgent'   // vence en 2 días o menos
  if (d <= 7) return 'soon'     // esta semana
  return 'ok'
}

function urgencyLabel(dateStr) {
  const d = daysUntil(dateStr)
  if (d === null) return ''
  if (d < 0) return `Venció hace ${Math.abs(d)} día(s)`
  if (d === 0) return '¡Vence hoy!'
  if (d === 1) return 'Vence mañana'
  return `Faltan ${d} días`
}

const IMPORTANCE_ORDER = { Alta: 0, Media: 1, Baja: 2 }

function App() {
  const [tasks, setTasks] = useState([])

  const [taskValue, setTaskValue] = useState('')
  const [subjectValue, setSubjectValue] = useState('')
  const [dateValue, setDateValue] = useState('')
  const [importanceValue, setImportanceValue] = useState('Media')

  // Escucha en tiempo real: cualquier cambio en Firestore (desde este u otro
  // dispositivo) actualiza la lista automáticamente.
  useEffect(() => {
    const q = query(tasksCol, orderBy('date', 'asc'))
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const rows = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
      setTasks(rows)
    })
    return unsubscribe
  }, [])

  const handleAddTask = async () => {
    if (taskValue.trim() === '' || subjectValue.trim() === '' || dateValue === '') {
      return
    }
    await addDoc(tasksCol, {
      task: taskValue.trim(),
      subject: subjectValue.trim(),
      importance: importanceValue,
      date: dateValue,
      done: false,
      createdAt: Date.now(),
    })
    setTaskValue('')
    setSubjectValue('')
    setDateValue('')
    setImportanceValue('Media')
  }

  const toggleDone = async (id, done) => {
    await updateDoc(doc(db, 'tasks', id), { done: !done })
  }

  const removeTask = async (id) => {
    await deleteDoc(doc(db, 'tasks', id))
  }

  // Ordena: pendientes primero, luego por urgencia (fecha más próxima) y por importancia.
  const sortedTasks = [...tasks].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1
    const da = daysUntil(a.date)
    const db = daysUntil(b.date)
    if (da !== db) return (da ?? Infinity) - (db ?? Infinity)
    return IMPORTANCE_ORDER[a.importance] - IMPORTANCE_ORDER[b.importance]
  })

  // Tareas que necesitan atención visible (urgentes o vencidas y no completadas).
  const alertTasks = sortedTasks.filter(
    (t) => !t.done && ['urgent', 'overdue'].includes(urgencyLevel(t.date))
  )

  return (
    <>
      <header>
        <h1>Recordatorio de tareas</h1>
      </header>

      {alertTasks.length > 0 && (
        <section className="alerts">
          <h2>¡Atención! Tareas por vencer</h2>
          <ul>
            {alertTasks.map((t) => (
              <li key={t.id} className={`alert-item ${urgencyLevel(t.date)}`}>
                <span className="alert-task">{t.task}</span>
                <span className="alert-meta">
                  {t.subject} · {urgencyLabel(t.date)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="inputs">
        <h2>Nueva tarea</h2>
        <div className="field">
          <label htmlFor="taskInput">Tarea</label>
          <input
            id="taskInput"
            type="text"
            placeholder="Ej. Ensayo sobre la Revolución"
            value={taskValue}
            onChange={(e) => setTaskValue(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="subjectInput">Materia</label>
          <input
            id="subjectInput"
            type="text"
            placeholder="Ej. Historia"
            value={subjectValue}
            onChange={(e) => setSubjectValue(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="importanceInput">Importancia</label>
          <select
            id="importanceInput"
            value={importanceValue}
            onChange={(e) => setImportanceValue(e.target.value)}
          >
            <option value="Alta">Alta</option>
            <option value="Media">Media</option>
            <option value="Baja">Baja</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="dateInput">Fecha de entrega</label>
          <input
            id="dateInput"
            type="date"
            value={dateValue}
            onChange={(e) => setDateValue(e.target.value)}
          />
        </div>

        <button className="submit" onClick={handleAddTask}>
          Agregar tarea
        </button>
      </section>

      <section className="tasks">
        <h2>Mis tareas</h2>
        {sortedTasks.length === 0 ? (
          <p className="empty">Todavía no has agregado ninguna tarea.</p>
        ) : (
          <ul className="task-list">
            {sortedTasks.map((t) => {
              const level = urgencyLevel(t.date)
              return (
                <li
                  key={t.id}
                  className={`task-card ${level} imp-${t.importance.toLowerCase()} ${
                    t.done ? 'done' : ''
                  }`}
                >
                  <div className="task-main">
                    <input
                      type="checkbox"
                      checked={t.done}
                      onChange={() => toggleDone(t.id, t.done)}
                      aria-label="Marcar como completada"
                    />
                    <div className="task-info">
                      <span className="task-title">{t.task}</span>
                      <span className="task-subject">{t.subject}</span>
                    </div>
                  </div>
                  <div className="task-side">
                    <span className={`badge imp-badge imp-${t.importance.toLowerCase()}`}>
                      {t.importance}
                    </span>
                    <span className={`badge date-badge ${level}`}>
                      {urgencyLabel(t.date)}
                    </span>
                    <button
                      className="delete"
                      onClick={() => removeTask(t.id)}
                      aria-label="Eliminar tarea"
                    >
                      ×
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </>
  )
}

export default App
