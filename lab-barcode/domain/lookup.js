import { validateGtin } from './gtin.js'

export function indexProducts(catalog) {
  if (catalog?.schemaVersion !== 1 || !Array.isArray(catalog.products)) {
    throw new Error('Catalogo non leggibile')
  }
  const index = new Map()
  const ids = new Set()
  for (const product of catalog.products) {
    if (!product?.id || ids.has(product.id)) throw new Error('ID assente o duplicato')
    ids.add(product.id)
    if (product.gtin === null) continue
    const { key } = validateGtin(product.gtin)
    if (!key || index.has(key)) throw new Error('GTIN non valido o ambiguo')
    index.set(key, product)
  }
  return index
}

export function lookup(index, code, options) {
  const result = validateGtin(code, options)
  if (result.error) return result
  const product = index.get(result.key)
  return product ? { product } : { error: 'missing' }
}
