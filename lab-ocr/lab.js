import './assets.js'

const el = id => document.getElementById(id)
const canvas = document.querySelector('canvas')
const bar = document.querySelector('progress')
const base = new URL('./', location.href).href
let ready = false
let busy = false
let generation = 0
let timer, frame, worker, imageURL

function controls() {
  for (const id of ['take','pick','language']) el(id).disabled = busy
  el('start').disabled = busy || !ready || canvas.hidden
  el('cancel').disabled = !busy
  el('text').readOnly = busy
  bar.hidden = !busy
}

async function prepare() {
  try {
    const reg = await navigator.serviceWorker.register('./sw.js', {updateViaCache:'none'})
    if (reg.scope !== base) throw Error()
    if (navigator.serviceWorker.controller?.scriptURL !== base + 'sw.js') {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(reject, 120000)
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          clearTimeout(timeout)
          resolve()
        }, {once:true})
        const check = () => { if (installing?.state === 'redundant') reject() }
        const installing = reg.installing
        installing?.addEventListener('statechange', check)
        check()
      })
    }
    const key = 'filo-lab:' + base + ':v2'
    if (navigator.serviceWorker.controller?.scriptURL !== base + 'sw.js' ||
        !await caches.has(key)) throw Error()
    const cache = await caches.open(key)
    const keys = new Set((await cache.keys()).map(request => request.url))
    if (self.ocrAssets.length !== 8 || !self.ocrAssets.every(path => keys.has(base + path))) throw Error()
    ready = true
    el('cache').textContent = 'Risorse OCR in cache · IT / EN / FR'
    controls()
  } catch {
    el('cache').textContent = 'OCR non pronto. Verifica spazio e connessione, poi ricarica. Puoi trascrivere a mano.'
  }
}

function finish(message) {
  clearTimeout(timer)
  busy = false
  bar.removeAttribute('value')
  el('state').textContent = message
  controls()
}

function dispose() {
  worker?.terminate()
  worker = null
  // La rimozione del contesto interrompe anche createWorker ancora in attesa.
  frame?.remove()
  frame = null
}

function clearImage() {
  if (imageURL) URL.revokeObjectURL(imageURL)
  imageURL = null
  canvas.width = canvas.height = 1
  canvas.hidden = true
}

function stop(message, reset = false) {
  generation++
  dispose()
  clearImage()
  if (reset) {
    el('text').value = ''
    el('init').textContent = el('read').textContent = '—'
  }
  finish(message)
}

async function select(input) {
  const file = input.files[0]
  input.value = ''
  if (!file || busy) return
  const id = ++generation
  clearImage()
  busy = true
  controls()
  el('state').textContent = 'Preparazione della foto…'
  timer = setTimeout(() => stop('Decodifica troppo lunga. Prova con un ritaglio.'), 20000)
  try {
    if (file.size > 20 * 1024 * 1024) throw Error()
    const img = new Image()
    imageURL = URL.createObjectURL(file)
    img.src = imageURL
    await img.decode()
    if (id !== generation) return
    const scale = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight))
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    URL.revokeObjectURL(imageURL)
    imageURL = null
    canvas.hidden = false
    finish('Foto pronta. Controlla orientamento e nitidezza.')
  } catch {
    if (id === generation) stop('Immagine non leggibile. Prova un JPEG o PNG sotto 20 MiB.')
  }
}

function seconds(start) {
  return ((performance.now() - start) / 1000).toFixed(2) + ' s'
}

async function recognize() {
  if (!ready || busy || canvas.hidden) return
  const id = ++generation
  busy = true
  controls()
  el('init').textContent = el('read').textContent = '—'
  const fail = () => {
    if (id === generation) stop('OCR interrotto. Prova una lingua sola o trascrivi il testo.')
  }
  timer = setTimeout(() => stop('Tempo scaduto dopo 90 s. Riprova con un ritaglio.'), 90000)
  try {
    if (!worker) {
      const start = performance.now()
      el('state').textContent = 'Inizializzazione OCR…'
      frame = document.createElement('iframe')
      frame.hidden = true
      frame.src = './engine.html'
      await new Promise((resolve, reject) => {
        frame.onload = resolve
        frame.onerror = reject
        document.body.append(frame)
      })
      if (id !== generation) return
      const root = base + 'vendor'
      const engine = await frame.contentWindow.Tesseract.createWorker(el('language').value.split('+'), 1, {
        workerPath: root + '/worker.min.js', workerBlobURL: false,
        corePath: root, langPath: root, gzip: false, cacheMethod: 'none',
        errorHandler: fail,
        logger: event => {
          if (!busy || !frame) return
          if (Number.isFinite(event.progress)) bar.value = event.progress
        }
      })
      if (id !== generation) return
      worker = engine
      el('init').textContent = seconds(start)
    } else {
      el('init').textContent = 'Già pronto'
    }
    el('state').textContent = 'Lettura del testo…'
    bar.value = 0
    // Trasmettere al worker solo pixel, senza metadati del file originale.
    const pixels = canvas.toDataURL('image/png')
    const start = performance.now()
    const {data} = await worker.recognize(pixels)
    if (id !== generation) return
    el('read').textContent = seconds(start)
    el('text').value = data.text.trim()
    finish(el('text').value ? 'Lettura completata. Verifica il testo.' : 'Nessun testo. Avvicina la fotocamera o trascrivi a mano.')
  } catch {
    fail()
  }
}

for (const [button, input] of [['take','camera'], ['pick','file']]) {
  el(button).onclick = () => el(input).click()
  el(input).onchange = () => select(el(input))
}
el('language').onchange = dispose
el('start').onclick = recognize
el('cancel').onclick = () => stop('Prova annullata. Foto rimossa.')
el('reset').onclick = () => stop('Prova cancellata.', true)
addEventListener('pagehide', () => stop('Prova cancellata.', true))
controls()
prepare()
