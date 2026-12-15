// Révision espacée (méthode de Leitner, 5 boîtes) et choix des questions d'une séance.
// Tout est pur : la date du jour est passée en paramètre, ce qui rend les tests simples.

/** Une date locale au format AAAA-MM-JJ. Les dates se comptent en jours entiers. */
export type Jour = string

export type Boite = 1 | 2 | 3 | 4 | 5

/** Ce que l'app retient d'une question déjà vue. */
export interface Carte {
  boite: Boite
  /** Jour à partir duquel la question est à revoir. */
  due: Jour
  bonnes: number
  mauvaises: number
  /** Jour de la dernière réponse. */
  vue: Jour
}

/** Toute la progression, enregistrée dans le localStorage. */
export interface Progression {
  version: number
  cartes: Record<string, Carte>
  /** Jours où au moins une réponse a été donnée. */
  jours: Jour[]
  /** Nombre de questions nouvelles vues le jour indiqué. */
  nouvelles: { jour: Jour; nombre: number }
  reglages: { nouvellesParJour: number }
  dernierExport: Jour | null
  creeLe: Jour
}

/** Ce que le choix des questions a besoin de savoir d'une question. */
export interface QuestionRef {
  id: string
  theme: string
  niveau: number
}

/** Délai avant la prochaine révision, en jours, pour les boîtes 1 à 5. */
export const INTERVALLES: Record<Boite, number> = { 1: 1, 2: 3, 3: 7, 4: 14, 5: 30 }
export const TAILLE_SEANCE = 10
export const NOUVELLES_PAR_JOUR = 10

// ---------- Dates ----------

function deux(n: number): string {
  return String(n).padStart(2, '0')
}

/** Le jour local (pas UTC) : une réponse à 23 h compte pour ce jour-là. */
export function jourDe(d: Date): Jour {
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`
}

export function estJour(v: unknown): v is Jour {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const [a, m, j] = v.split('-').map(Number)
  const d = new Date(Date.UTC(a, m - 1, j))
  return d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === j
}

function numero(jour: Jour): number {
  const [a, m, j] = jour.split('-').map(Number)
  return Math.round(Date.UTC(a, m - 1, j) / 86_400_000)
}

export function ajouterJours(jour: Jour, n: number): Jour {
  const d = new Date((numero(jour) + n) * 86_400_000)
  return `${d.getUTCFullYear()}-${deux(d.getUTCMonth() + 1)}-${deux(d.getUTCDate())}`
}

/** Nombre de jours de `a` à `b` (positif si b est après a). */
export function ecartJours(a: Jour, b: Jour): number {
  return numero(b) - numero(a)
}

/** Les 7 jours (lundi à dimanche) de la semaine qui contient `jour`. */
export function semaine(jour: Jour): Jour[] {
  const [a, m, j] = jour.split('-').map(Number)
  const lundi = ajouterJours(jour, -((new Date(Date.UTC(a, m - 1, j)).getUTCDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i))
}

// ---------- Boîtes ----------

/**
 * Nouvelle carte après une réponse.
 * Question nouvelle : boîte 1 quelle que soit la réponse.
 * Bonne réponse : une boîte plus haut (5 au maximum). Mauvaise : retour en boîte 1.
 */
export function repondre(carte: Carte | undefined, juste: boolean, jour: Jour): Carte {
  let boite: Boite
  if (!carte || !juste) boite = 1
  else boite = Math.min(carte.boite + 1, 5) as Boite
  return {
    boite,
    due: ajouterJours(jour, INTERVALLES[boite]),
    bonnes: (carte?.bonnes ?? 0) + (juste ? 1 : 0),
    mauvaises: (carte?.mauvaises ?? 0) + (juste ? 0 : 1),
    vue: jour,
  }
}

export function estDue(carte: Carte, jour: Jour): boolean {
  return carte.due <= jour
}

/** Combien de questions nouvelles peuvent encore être vues aujourd'hui. */
export function nouvellesRestantes(p: Progression, jour: Jour): number {
  const vues = p.nouvelles.jour === jour ? p.nouvelles.nombre : 0
  return Math.max(0, p.reglages.nouvellesParJour - vues)
}

/**
 * Enregistre une réponse d'une séance normale : met la carte à jour,
 * compte la question nouvelle et marque le jour comme joué.
 * Renvoie une nouvelle progression (l'ancienne n'est pas modifiée).
 */
export function noterReponse(p: Progression, id: string, juste: boolean, jour: Jour): Progression {
  const avant = p.cartes[id]
  const nouvelles =
    avant === undefined
      ? { jour, nombre: (p.nouvelles.jour === jour ? p.nouvelles.nombre : 0) + 1 }
      : p.nouvelles
  return {
    ...marquerJour(p, jour),
    cartes: { ...p.cartes, [id]: repondre(avant, juste, jour) },
    nouvelles,
  }
}

export function marquerJour(p: Progression, jour: Jour): Progression {
  if (p.jours.includes(jour)) return p
  return { ...p, jours: [...p.jours, jour].sort() }
}

// ---------- Choix des questions ----------

/** Questions dues, les plus en retard d'abord (puis la boîte la plus basse). */
export function questionsDues<Q extends QuestionRef>(questions: Q[], cartes: Record<string, Carte>, jour: Jour): Q[] {
  const rang = new Map(questions.map((q, i) => [q.id, i]))
  return questions
    .filter((q) => cartes[q.id] && estDue(cartes[q.id], jour))
    .sort((a, b) => {
      const ca = cartes[a.id]
      const cb = cartes[b.id]
      if (ca.due !== cb.due) return ca.due < cb.due ? -1 : 1
      if (ca.boite !== cb.boite) return ca.boite - cb.boite
      return rang.get(a.id)! - rang.get(b.id)!
    })
}

/**
 * Questions jamais vues, dans l'ordre où les proposer : niveau 1, puis 2, puis 3 ;
 * dans un niveau, on alterne les thèmes. Pour qu'aucun thème ne pèse plus qu'un autre,
 * le prochain thème servi est toujours celui qui compte le moins de questions déjà vues
 * (en comptant celles déjà placées dans la liste) ; à égalité, l'ordre des thèmes de `questions`.
 * Sans ce compte, le premier thème de la liste passerait en tête chaque jour.
 */
export function ordreNouvelles<Q extends QuestionRef>(questions: Q[], cartes: Record<string, Carte>): Q[] {
  const nouvelles = questions.filter((q) => !cartes[q.id])
  const themes = [...new Set(questions.map((q) => q.theme))]
  const vues = new Map(themes.map((t) => [t, questions.filter((q) => q.theme === t && cartes[q.id]).length]))
  const niveaux = [...new Set(nouvelles.map((q) => q.niveau))].sort((a, b) => a - b)
  const resultat: Q[] = []
  for (const niveau of niveaux) {
    const files = new Map(themes.map((t) => [t, nouvelles.filter((q) => q.niveau === niveau && q.theme === t)]))
    for (;;) {
      let choisi: string | undefined
      for (const t of themes) {
        if (files.get(t)!.length && (choisi === undefined || vues.get(t)! < vues.get(choisi)!)) choisi = t
      }
      if (choisi === undefined) break
      resultat.push(files.get(choisi)!.shift()!)
      vues.set(choisi, vues.get(choisi)! + 1)
    }
  }
  return resultat
}

/**
 * Questions d'une séance : d'abord les dues, puis des nouvelles jusqu'à `taille`,
 * sans dépasser la limite de nouvelles du jour. Liste vide : « Tu es à jour ».
 */
export function choisirSeance<Q extends QuestionRef>(
  questions: Q[],
  p: Progression,
  jour: Jour,
  taille = TAILLE_SEANCE,
): Q[] {
  const dues = questionsDues(questions, p.cartes, jour).slice(0, taille)
  const place = Math.min(taille - dues.length, nouvellesRestantes(p, jour))
  const nouvelles = place > 0 ? ordreNouvelles(questions, p.cartes).slice(0, place) : []
  return [...dues, ...nouvelles]
}

/**
 * Pour « Tu es à jour » : les questions déjà vues les plus difficiles
 * (boîte la plus basse, puis le plus d'erreurs, puis la plus faible part de bonnes réponses).
 */
export function plusDifficiles<Q extends QuestionRef>(
  questions: Q[],
  cartes: Record<string, Carte>,
  taille = TAILLE_SEANCE,
): Q[] {
  const taux = (c: Carte) => c.bonnes / Math.max(1, c.bonnes + c.mauvaises)
  return questions
    .filter((q) => cartes[q.id])
    .map((q, i) => ({ q, c: cartes[q.id], i }))
    .sort((a, b) => a.c.boite - b.c.boite || b.c.mauvaises - a.c.mauvaises || taux(a.c) - taux(b.c) || a.i - b.i)
    .slice(0, taille)
    .map((x) => x.q)
}

// ---------- Statistiques ----------

export interface StatTheme {
  theme: string
  total: number
  vues: number
  maitrisees: number
  /** Part des questions du thème en boîte 5, de 0 à 1. */
  progression: number
}

export function statsParTheme(questions: QuestionRef[], cartes: Record<string, Carte>): StatTheme[] {
  const themes = [...new Set(questions.map((q) => q.theme))]
  return themes.map((theme) => {
    const qs = questions.filter((q) => q.theme === theme)
    const vues = qs.filter((q) => cartes[q.id]).length
    const maitrisees = qs.filter((q) => cartes[q.id]?.boite === 5).length
    return { theme, total: qs.length, vues, maitrisees, progression: qs.length ? maitrisees / qs.length : 0 }
  })
}
