export function productCard(p) {
  const card = document.createElement('article')
  card.textContent = p.brand + ' · Taglia ' + p.size + ' · GTIN ' + p.gtin
  return card
}
