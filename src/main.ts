import './style.css'

// Placeholder until the engine lands: plain-text clock.
const app = document.querySelector<HTMLDivElement>('#app')!
const tick = () => {
  const d = new Date()
  app.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
tick()
setInterval(tick, 1000)
