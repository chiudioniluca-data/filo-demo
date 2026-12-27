import { interpret } from './domain/interpret.js'
import { monitorOffline } from './offline.js'
import { indexProducts, lookup } from './domain/lookup.js'
import { productCard } from './ui/product.js'
import { createScanner } from './services/scanner.js'

const el = id => document.getElementById(id)
const input = el('code')
const result = el('result')
const messages = {
  digits: 'Codice non valido. Inserisci solo le cifre, senza spazi.',
  length: 'Formato non supportato. Usa 8, 12 o 13 cifre.',
  invalid: 'Codice non valido. Controlla le cifre trascritte.',
  missing: 'Prodotto non ancora presente nel database di Filo.'
}

// Un unico spazio per l'esito: una scheda oppure un messaggio.
function showMessage(text) {
  const message = document.createElement('p')
  message.textContent = text
  result.replaceChildren(message)
}

function confirmation(button) {
  const Audio = window.AudioContext || window.webkitAudioContext
  const key = 'filo-barcode.sound'
  let enabled = true, context
  try { enabled = localStorage.getItem(key) !== 'off' } catch {}
  function update() {
    button.hidden = !Audio
    button.setAttribute('aria-pressed', String(enabled))
  }
  function prepare() {
    if (!enabled || !Audio) return
    try {
      context ??= new Audio()
      if (context.state !== 'running') context.resume().catch(() => {})
    } catch { button.hidden = true }
  }
  button.onclick = () => {
    enabled = !enabled
    try { localStorage.setItem(key, enabled ? 'on' : 'off') } catch {}
    update()
    prepare()
  }
  update()
  return { prepare, play() {
    if (!enabled || context?.state !== 'running') return
    try {
      for (const [offset, frequency] of [[0, 660], [.065, 880]]) {
        const t = context.currentTime + offset
        const tone = context.createOscillator()
        const gain = context.createGain()
        tone.frequency.value = frequency
        gain.gain.setValueAtTime(0, t)
        gain.gain.linearRampToValueAtTime(.09, t + .008)
        gain.gain.exponentialRampToValueAtTime(.0001, t + .085)
        tone.connect(gain).connect(context.destination)
        tone.start(t)
        tone.stop(t + .09)
      }
    } catch {}
  }}
}

async function start() {
  const response = await fetch('./data/products.json', {cache:'no-store'})
  if (!response.ok) throw new Error('Catalogo non disponibile')
  const index = indexProducts(await response.json())
  const scanAvailable = Boolean(globalThis.ZXingBrowser?.BrowserMultiFormatReader)
  const initial = 'Catalogo locale · ' + index.size + ' varianti' +
    (scanAvailable ? '' : ' · Lettore non disponibile, usa le cifre.')
  const fileInput = el('image')
  const notice = el('notice')
  const diagnostics = el('diagnosis')
  const sound = confirmation(el('sound'))
  const scanner = createScanner(document.querySelector('video'), acquired,
    message => {
      finish()
      showMessage(message)
    }, el('torch'))
  const finder = el('finder')
  // Solo il dialogo aperto intercetta il gesto a due dita su WebKit.
  function preventZoom(event) {
    if (finder.open && (event.type.startsWith('gesture') || event.touches?.length > 1)) {
      event.preventDefault()
    }
  }
  for (const type of ['gesturestart','gesturechange','touchstart','touchmove']) {
    finder.addEventListener(type, preventZoom, { passive:false })
  }
  let mode

  function finish(message = '') {
    scanner.stop()
    if (finder.open) finder.close()
    mode = null
    el('stop').hidden = true
    fileInput.value = ''
    notice.textContent = message
  }
  function acquired(scan) {
    const {gtin, kind} = interpret(scan)
    const format = scan.format.replace('_', '-').replace('DATA-MATRIX','Data Matrix').replace('QR-CODE','QR Code')
    if (gtin) {
      search(gtin, true)
    } else {
      finish()
      input.value = ''
      showMessage(kind + ' · Identificativo prodotto non determinato.')
    }
    const details = document.createElement('details')
    const summary = document.createElement('summary')
    summary.textContent = format + (gtin ? ' · GTIN ' + gtin : '') + ' · Contenuto originale'
    const content = document.createElement('pre')
    content.textContent = scan.raw
    details.append(summary, content)
    if (result.children[0].tagName === 'P') result.append(details)
    else result.children[0].append(details)
    if (gtin) sound.play()
  }
  function search(code, scanned = false) {
    finish()
    input.value = scanned && code.length === 14 ? '' : code
    const { error, product } = lookup(index, code, {allow14:scanned})
    if (error) showMessage(messages[error])
    else result.replaceChildren(productCard(product))
  }
  function begin(kind) {
    finish()
    mode = kind
    diagnostics.hidden = true
    el('stop').hidden = kind !== 'photo'
  }
  document.querySelector('form').onsubmit = event => {
    event.preventDefault()
    diagnostics.hidden = true
    search(input.value)
  }
  input.oninput = () => { if (mode) finish() }
  el('live').onclick = () => {
    begin('live')
    finder.showModal()
    sound.prepare()
    scanner.live()
  }
  el('photo').onclick = () => {
    finish()
    sound.prepare()
    fileInput.click()
  }
  fileInput.onchange = event => {
    const file = event.target.files[0]
    if (!file) return
    begin('photo')
    notice.textContent = 'Lettura della foto…'
    const report = window.location?.hash === '#diagnosi' ? text => {
      diagnostics.hidden = false
      diagnostics.textContent = text
    } : undefined
    scanner.photo(file, report)
  }
  el('stop').onclick = el('close').onclick = () => finish()
  finder.oncancel = event => {
    event.preventDefault()
    finish()
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode) finish()
  })
  window.addEventListener('pagehide', () => {
    finish()
    diagnostics.textContent = ''
    input.value = ''
    showMessage(initial)
  })
  finish()
  showMessage(initial)
  el('live').disabled = el('photo').disabled = !scanAvailable
  el('search').disabled = false
  if (window.navigator) monitorOffline(el('offline'), scanAvailable)
}

start().catch(() => {
  el('offline').textContent = 'Offline non disponibile'
  showMessage('Catalogo non disponibile o incoerente. Controlla il server e ricarica.')
})
