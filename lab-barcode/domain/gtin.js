// La chiave a 14 cifre serve soltanto al confronto. Il valore letto resta intatto.
export function validateGtin(value) {
  if (typeof value !== 'string' || /[^0-9]/.test(value) || !value) {
    return { error: 'digits' }
  }
  if (![8, 12, 13].includes(value.length)) return { error: 'length' }
  let sum = 0
  for (let i = 0; i < value.length; i++) {
    sum += Number(value[value.length - 1 - i]) * (i % 2 ? 3 : 1)
  }
  if (sum % 10 || /^0+$/.test(value)) return { error: 'invalid' }
  return { value, key: value.padStart(14, '0') }
}
