// Petit outil pour créer les éléments de la page.
// Tout le texte passe par des nœuds texte : jamais d'innerHTML, donc aucun
// contenu (question, fichier importé) ne peut être interprété comme du HTML.

export type Enfant = Node | string | number | null | undefined | false

interface Props {
  class?: string
  on?: Partial<{ [K in keyof HTMLElementEventMap]: (e: HTMLElementEventMap[K]) => void }>
  [attribut: string]: unknown
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...enfants: Enfant[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [cle, valeur] of Object.entries(props)) {
    if (valeur === undefined || valeur === null || valeur === false) continue
    if (cle === 'class') el.className = String(valeur)
    else if (cle === 'on') {
      for (const [evt, fn] of Object.entries(valeur as Record<string, EventListener>)) el.addEventListener(evt, fn)
    } else if (cle === 'style' && typeof valeur === 'object') Object.assign(el.style, valeur)
    else el.setAttribute(cle, valeur === true ? '' : String(valeur))
  }
  for (const enfant of enfants) {
    if (enfant === null || enfant === undefined || enfant === false) continue
    el.append(typeof enfant === 'number' ? String(enfant) : enfant)
  }
  return el
}

/** Texte avec des morceaux de code entre `accents graves`, affichés en police à chasse fixe. */
export function texteRiche(texte: string): Node[] {
  return texte.split(/`([^`\n]+)`/).map((morceau, i) => (i % 2 === 1 ? h('code', {}, morceau) : document.createTextNode(morceau)))
}

/** Un extrait de code, où le trou « ___ » est mis en valeur (ou remplacé par `remplissage`). */
export function blocCode(code: string, remplissage?: string): HTMLElement {
  const morceaux = code.split('___')
  const enfants: Node[] = []
  morceaux.forEach((m, i) => {
    enfants.push(document.createTextNode(m))
    if (i < morceaux.length - 1) {
      enfants.push(h('span', { class: remplissage === undefined ? 'trou' : 'trou rempli' }, remplissage ?? '___'))
    }
  })
  return h('pre', { class: 'code', tabindex: '0' }, h('code', {}, ...enfants))
}

/** Un petit tableau en texte brut (champ « donnees »), dans une carte en chasse fixe. */
export function blocDonnees(donnees: string): HTMLElement {
  return h('pre', { class: 'code donnees', tabindex: '0', 'aria-label': 'Données' }, donnees)
}
