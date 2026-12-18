// Sauvegarde de la progression dans le localStorage, avec un numéro de version
// et des migrations, plus la lecture validée d'un fichier importé.

import { ecartJours, estJour, TAILLE_SEANCE, type Boite, type Carte, type Jour, type Progression } from './srs'

export const VERSION = 2
export const CLE = 'dcq-progression'
const CLE_ILLISIBLE = 'dcq-progression-illisible'
export const CHOIX_SEANCE = [10, 20, 30]
export const RAPPEL_EXPORT_JOURS = 14
/** Un fichier de sauvegarde normal fait quelques dizaines de Ko. */
export const TAILLE_IMPORT_MAX = 2_000_000

export function progressionVide(jour: Jour): Progression {
  return {
    version: VERSION,
    cartes: {},
    jours: [],
    reglages: { parSeance: TAILLE_SEANCE },
    dernierExport: null,
    creeLe: jour,
  }
}

/**
 * Migrations : MIGRATIONS[n] transforme des données de version n en version n + 1.
 * Pour changer le format plus tard : monter VERSION et ajouter une entrée ici.
 */
const MIGRATIONS: Record<number, (d: Record<string, unknown>) => Record<string, unknown>> = {
  // Version 0 : données sans numéro de version. Rien à convertir, la validation complète.
  0: (d) => ({ ...d, version: 1 }),
  // Version 1 -> 2 : plus de limite de nouvelles par jour (champ `nouvelles` supprimé) ;
  // le réglage devient le nombre de questions par séance (10, 20 ou 30). Les cartes restent intactes.
  1: (d) => {
    const { nouvelles: _ancien, ...reste } = d
    const r = d.reglages
    const ancien = objet(r) && typeof r.nouvellesParJour === 'number' ? r.nouvellesParJour : TAILLE_SEANCE
    const parSeance = objet(r) && typeof r.parSeance === 'number' ? r.parSeance : ancien <= 10 ? 10 : ancien <= 20 ? 20 : 30
    return { ...reste, version: 2, reglages: { parSeance } }
  },
}

export function migrer(d: Record<string, unknown>): Record<string, unknown> {
  let version = d.version === undefined ? 0 : d.version
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) {
    throw new Error('numéro de version invalide')
  }
  if (version > VERSION) {
    throw new Error("sauvegarde créée par une version plus récente de l'app")
  }
  while (version < VERSION) {
    d = MIGRATIONS[version](d)
    version++
  }
  return d
}

function objet(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function entier(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
}

function lireCarte(id: string, v: unknown): Carte {
  if (!objet(v)) throw new Error(`carte ${id} illisible`)
  if (!entier(v.boite, 1, 5)) throw new Error(`carte ${id} : boîte invalide`)
  if (!estJour(v.due) || !estJour(v.vue)) throw new Error(`carte ${id} : date invalide`)
  if (!entier(v.bonnes, 0, 1e6) || !entier(v.mauvaises, 0, 1e6)) throw new Error(`carte ${id} : compteurs invalides`)
  return { boite: v.boite as Boite, due: v.due, vue: v.vue, bonnes: v.bonnes, mauvaises: v.mauvaises }
}

/**
 * Lit des données inconnues (localStorage ou fichier importé) : migre, vérifie chaque champ
 * et reconstruit un objet propre. Lève une erreur au message lisible si quelque chose cloche.
 */
export function lireProgression(brut: unknown): Progression {
  if (!objet(brut)) throw new Error("ce n'est pas une sauvegarde Data Career Quiz")
  const d = migrer(brut)

  if (!objet(d.cartes)) throw new Error('liste des questions absente')
  const cartes: Record<string, Carte> = Object.create(null)
  for (const [id, c] of Object.entries(d.cartes)) {
    if (!/^[\w.-]{1,64}$/.test(id)) throw new Error('identifiant de question invalide')
    cartes[id] = lireCarte(id, c)
  }

  if (!Array.isArray(d.jours) || !d.jours.every(estJour)) throw new Error('jours joués invalides')
  const jours = [...new Set(d.jours as Jour[])].sort()

  if (!objet(d.reglages) || !entier(d.reglages.parSeance, 1, 100)) throw new Error('réglages invalides')
  if (d.dernierExport !== null && !estJour(d.dernierExport)) throw new Error("date d'export invalide")
  if (!estJour(d.creeLe)) throw new Error('date de création invalide')

  return {
    version: VERSION,
    cartes: { ...cartes },
    jours,
    reglages: { parSeance: d.reglages.parSeance },
    dernierExport: d.dernierExport as Jour | null,
    creeLe: d.creeLe,
  }
}

/** Lit le texte d'un fichier importé. */
export function lireFichierImporte(texte: string): Progression {
  if (texte.length > TAILLE_IMPORT_MAX) throw new Error('fichier trop gros pour être une sauvegarde')
  let brut: unknown
  try {
    brut = JSON.parse(texte)
  } catch {
    throw new Error("le fichier n'est pas du JSON valide")
  }
  return lireProgression(brut)
}

/** Charge la progression. Si elle est illisible, on la met de côté plutôt que de l'effacer. */
export function charger(stockage: Storage, jour: Jour): Progression {
  const texte = stockage.getItem(CLE)
  if (texte === null) return progressionVide(jour)
  try {
    return lireProgression(JSON.parse(texte))
  } catch {
    try {
      stockage.setItem(CLE_ILLISIBLE, texte)
    } catch {
      // Stockage plein : tant pis pour la copie.
    }
    return progressionVide(jour)
  }
}

export function enregistrer(stockage: Storage, p: Progression): boolean {
  try {
    stockage.setItem(CLE, JSON.stringify(p))
    return true
  } catch {
    return false
  }
}

export function texteExport(p: Progression): string {
  return JSON.stringify({ app: 'data-career-quiz', ...p }, null, 1)
}

export function nomFichierExport(jour: Jour): string {
  return `data-career-quiz-sauvegarde-${jour}.json`
}

/** Rappel discret à l'accueil : 14 jours sans export (comptés depuis le premier jour joué si jamais exporté). */
export function rappelExport(p: Progression, jour: Jour): boolean {
  if (Object.keys(p.cartes).length === 0) return false
  const depuis = p.dernierExport ?? p.jours[0] ?? p.creeLe
  return ecartJours(depuis, jour) >= RAPPEL_EXPORT_JOURS
}
