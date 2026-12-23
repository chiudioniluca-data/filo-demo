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

async function start() {
  const response = await fetch('./data/products.json', {cache:'no-store'})
  if (!response.ok) throw new Error('Catalogo non disponibile')
  const index = indexProducts(await response.json())
  const scanAvailable = Boolean(globalThis.ZXingBrowser?.BrowserMultiFormatReader)
  const initial = 'Catalogo locale · ' + index.size + ' varianti' +
    (scanAvailable ? '' : ' · Lettore non disponibile, usa le cifre.')
  const scanner = createScanner(document.querySelector('video'), search, reset)

  function reset(message = initial) {
    showMessage(message)
    scanner.stop()
    el('stop').hidden = true
    el('image').value = ''
  }
  function search(code) {
    reset()
    input.value = code
    const { error, product } = lookup(index, code)
    if (error) showMessage(messages[error])
    else result.replaceChildren(productCard(product))
  }
  function begin(message) {
    reset(message)
    input.value = ''
    el('stop').hidden = false
  }
  document.querySelector('form').onsubmit = event => {
    event.preventDefault()
    search(input.value)
  }
  input.oninput = () => {
    // Conserva l'esito precedente. Interrompi solo un'acquisizione in corso.
    if (!el('stop').hidden) reset()
  }
  el('live').onclick = () => {
    begin('Inquadra un solo codice, orizzontale e al centro.')
    scanner.live()
  }
  el('photo').onclick = () => {
    reset()
    input.value = ''
    el('image').click()
  }
  el('image').onchange = event => {
    const file = event.target.files[0]
    if (!file) return
    begin('Lettura della foto…')
    scanner.photo(file)
  }
  el('stop').onclick = () => reset('Lettura interrotta.')
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !el('stop').hidden) reset('Lettura interrotta.')
  })
  window.addEventListener('pagehide', () => {
    input.value = ''
    reset()
  })
  reset()
  el('live').disabled = el('photo').disabled = !scanAvailable
  el('search').disabled = false
  if (window.navigator) monitorOffline(el('offline'), scanAvailable)
}

start().catch(() => {
  el('offline').textContent = 'Offline non disponibile'
  showMessage('Catalogo non disponibile o incoerente. Controlla il server e ricarica.')
})
