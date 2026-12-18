const button = document.querySelector('button')
const result = document.querySelector('#result')
const status = document.querySelector('#status')

button.addEventListener('click', async () => {
  button.disabled = true
  try {
    const response = await fetch('./data/demo.json')
    if (!response.ok) throw new Error('Dati non disponibili')
    const demo = await response.json()
    const title = document.createElement('small')
    title.textContent = demo.title
    const rows = demo.items.map(item => {
      const row = document.createElement('div')
      const value = document.createElement('b')
      value.textContent = item.percent + '%'
      row.append(item.name, value)
      return row
    })
    result.replaceChildren(title, ...rows)
    button.firstElementChild.textContent = 'Ricarica campione'
  } catch {
    result.textContent = 'Campione non disponibile. Riapri la pagina con il server attivo e riprova.'
  } finally {
    button.disabled = false
  }
})
button.disabled = false

async function prepare() {
  try {
    const registration = await navigator.serviceWorker.register('./sw.js')
    function update() {
      if (navigator.serviceWorker.controller) {
        status.textContent = 'Cache attiva'
        status.className = 'ready'
      }
    }
    navigator.serviceWorker.addEventListener('controllerchange', update)
    update()
    const worker = registration.installing
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'redundant' && !navigator.serviceWorker.controller) {
        status.textContent = 'Offline non disponibile'
      }
    })
  } catch {
    status.textContent = 'Offline non disponibile'
  }
}
prepare()
