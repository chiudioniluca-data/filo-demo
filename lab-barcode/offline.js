function verify(controller) {
  return new Promise(resolve => {
    const channel = new MessageChannel()
    function done(ok) {
      clearTimeout(timer)
      channel.port1.close()
      resolve(ok)
    }
    const timer = setTimeout(() => done(false), 15000)
    channel.port1.onmessage = event => done(event.data === true)
    controller.postMessage('check-barcode', [channel.port2])
  })
}

export async function monitorOffline(label, scannerReady) {
  const workers = navigator.serviceWorker
  const base = new URL('./', location.href).href
  const unavailable = 'Offline non confermato. Ricarica con la rete attiva.'
  let sequence = 0
  async function check() {
    const current = ++sequence
    label.textContent = 'Verifica disponibilità offline…'
    try {
      const controller = workers.controller
      if (scannerReady && controller?.scriptURL === base + 'sw.js' &&
          await verify(controller) && controller === workers.controller) {
        if (current === sequence) label.textContent = 'Pronta per l’uso offline'
        return
      }
    } catch { /* Il worker può cambiare durante il controllo. */ }
    if (current === sequence) label.textContent = unavailable
  }
  if (!workers || !scannerReady) {
    label.textContent = unavailable
    return
  }
  workers.addEventListener('controllerchange', check)
  window.addEventListener('pageshow', event => { if (event.persisted) check() })
  window.addEventListener('online', check)
  window.addEventListener('offline', check)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check() })
  try {
    const registration = await workers.register('./sw.js', { updateViaCache: 'none' })
    if (registration.scope !== base) throw Error()
    const worker = registration.installing || registration.waiting || registration.active
    if (worker && worker.state !== 'activated') {
      worker.addEventListener('statechange', () => {
        if (['activated', 'redundant'].includes(worker.state)) check()
      })
    } else await check()
  } catch {
    // Un worker già installato può controllare la pagina anche senza rete.
    await check()
  }
}
