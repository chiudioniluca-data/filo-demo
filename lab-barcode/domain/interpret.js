import { validateGtin } from './gtin.js'

const lengths = new Map([['EAN_13',13], ['EAN_8',8], ['UPC_A',12]])
const gs = '\x1d'

// GS1 CSET 82. Solo struttura dei campi, nessuna deduzione sulla variante.
const cset82 = /^[!"%&'()*+,\-./0-9:;<=>?A-Z_a-z]+$/
function validTail(rest) {
  if (!rest) return true
  const seen = new Set()
  for (const field of rest.split(gs)) {
    const ai = /^(10|21|240|422)/.exec(field)?.[0]
    if (!ai || seen.has(ai)) return false
    seen.add(ai)
    const value = field.slice(ai.length)
    if (ai === '422') {
      if (!/^\d{3}$/.test(value)) return false
    } else if (value.length > (ai === '240' ? 30 : 20) || !cset82.test(value)) return false
  }
  return true
}

function candidate({format, raw, fnc1}) {
  if (lengths.has(format)) return raw.length === lengths.get(format) ? raw : ''
  if (format !== 'DATA_MATRIX' || !fnc1 || !raw.startsWith(gs + '01')) return null
  const rest = raw.slice(17)
  if (!validTail(rest)) return null
  return raw.slice(3,17)
}

export function interpret(scan) {
  const {format, raw} = scan
  const value = candidate(scan)
  if (value !== null) {
    const valid = format !== 'DATA_MATRIX' || value.length === 14
    if (valid && !validateGtin(value, {allow14:true}).error) return {kind:'GTIN', gtin:value}
    return {kind:'GTIN non valido'}
  }
  if (/^https?:\/\/[^\s\\]+$/i.test(raw) && URL.canParse(raw)) return {kind:'URL'}
  if (format === 'ITF' || /^\d+$/.test(raw)) return {kind:'Codice numerico · possibile codice proprietario'}
  return {kind:'Altro contenuto'}
}
