// Validation des fichiers questions/*.json.
// Utilisée au build (vite.config.ts) : une question invalide fait échouer le build
// avec un message qui dit quel fichier, quelle question et quel problème.
// Ce module n'utilise ni le DOM ni Node, pour servir aussi dans les tests.

export type QuestionType = 'qcm' | 'code-sortie' | 'code-completer' | 'vrai-faux'

export interface Question {
  id: string
  type: QuestionType
  niveau: 1 | 2 | 3
  enonce: string
  code?: string
  /** Petit tableau en texte brut (qcm et vrai-faux), affiché en chasse fixe. */
  donnees?: string
  choix: string[]
  bonne: number
  explication: string
  pourquoi_faux?: Record<string, string>
  // attendu et verif servent au script de vérification ; l'app les ignore.
  attendu?: string
  verif?: string
}

export interface ThemeFile {
  theme: string
  titre: string
  questions: Question[]
}

const TYPES: QuestionType[] = ['qcm', 'code-sortie', 'code-completer', 'vrai-faux']
/** Même limite que les extraits de code : lisible sans défilement sur un iPhone. */
export const DONNEES_LIGNES_MAX = 8
export const DONNEES_LARGEUR_MAX = 38
const CLES_FICHIER = new Set(['theme', 'titre', 'questions'])
const CLES_QUESTION = new Set([
  'id', 'type', 'niveau', 'enonce', 'code', 'donnees', 'choix', 'bonne',
  'explication', 'pourquoi_faux', 'attendu', 'verif',
])

function estTexte(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0
}

function estObjet(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** Contrôle une question ; renvoie la liste des problèmes (vide si elle est valide). */
export function problemesQuestion(q: unknown): string[] {
  const p: string[] = []
  if (!estObjet(q)) return ["n'est pas un objet"]

  for (const cle of Object.keys(q)) {
    if (!CLES_QUESTION.has(cle)) p.push(`clé inconnue « ${cle} »`)
  }
  if (!estTexte(q.id)) p.push('id manquant ou vide')
  if (!TYPES.includes(q.type as QuestionType)) {
    p.push(`type « ${String(q.type)} » inconnu (attendu : ${TYPES.join(', ')})`)
  }
  if (q.niveau !== 1 && q.niveau !== 2 && q.niveau !== 3) {
    p.push(`niveau ${JSON.stringify(q.niveau)} invalide (attendu : 1, 2 ou 3)`)
  }
  if (!estTexte(q.enonce)) p.push('enonce manquant ou vide')
  if (!estTexte(q.explication)) p.push('explication manquante ou vide')

  const typeCode = q.type === 'code-sortie' || q.type === 'code-completer'
  if (q.code !== undefined && !estTexte(q.code)) p.push('code vide ou pas un texte')
  if (typeCode && !estTexte(q.code)) p.push(`code obligatoire pour le type ${String(q.type)}`)
  if (q.type === 'code-completer' && estTexte(q.code) && !q.code.includes('___')) {
    p.push('code-completer sans trou « ___ » dans le code')
  }

  if (q.donnees !== undefined) {
    if (q.type !== 'qcm' && q.type !== 'vrai-faux') {
      p.push(`donnees réservé aux types qcm et vrai-faux (type ${String(q.type)})`)
    }
    if (!estTexte(q.donnees)) {
      p.push('donnees vide ou pas un texte')
    } else {
      const lignes = q.donnees.split('\n')
      if (lignes.length > DONNEES_LIGNES_MAX) {
        p.push(`donnees : ${lignes.length} lignes (${DONNEES_LIGNES_MAX} au maximum)`)
      }
      lignes.forEach((ligne, i) => {
        if (ligne.length > DONNEES_LARGEUR_MAX) {
          p.push(`donnees : ligne ${i + 1} de ${ligne.length} caractères (${DONNEES_LARGEUR_MAX} au maximum)`)
        }
      })
      if (q.donnees.includes('\t')) p.push('donnees : tabulation interdite (les colonnes se décaleraient), utiliser des espaces')
    }
  }

  const choix = q.choix
  let nbChoix = 0
  if (!Array.isArray(choix) || !choix.every(estTexte)) {
    p.push('choix doit être une liste de textes non vides')
  } else {
    nbChoix = choix.length
    if (q.type === 'vrai-faux') {
      if (choix.length !== 2 || choix[0] !== 'Vrai' || choix[1] !== 'Faux') {
        p.push('vrai-faux : choix doit valoir exactement ["Vrai", "Faux"]')
      }
    } else if (choix.length !== 4) {
      p.push(`${choix.length} choix au lieu de 4`)
    }
    if (new Set(choix).size !== choix.length) p.push('deux choix identiques')
  }

  if (!Number.isInteger(q.bonne)) {
    p.push('bonne doit être un entier')
  } else if (nbChoix > 0 && ((q.bonne as number) < 0 || (q.bonne as number) >= nbChoix)) {
    p.push(`bonne = ${q.bonne as number} hors limites (0 à ${nbChoix - 1})`)
  }

  if (q.pourquoi_faux !== undefined) {
    if (!estObjet(q.pourquoi_faux)) {
      p.push('pourquoi_faux doit être un objet { "index": "texte" }')
    } else {
      for (const [cle, texte] of Object.entries(q.pourquoi_faux)) {
        const i = Number(cle)
        if (!/^\d+$/.test(cle) || i >= nbChoix) {
          p.push(`pourquoi_faux : clé « ${cle} » ne désigne aucun choix`)
        } else if (i === q.bonne) {
          p.push(`pourquoi_faux : clé « ${cle} » désigne la bonne réponse`)
        }
        if (!estTexte(texte)) p.push(`pourquoi_faux : texte vide pour la clé « ${cle} »`)
      }
    }
  }
  if (q.attendu !== undefined && typeof q.attendu !== 'string') p.push('attendu doit être un texte')
  if (q.verif !== undefined && typeof q.verif !== 'string') p.push('verif doit être un texte')
  return p
}

/**
 * Contrôle tous les fichiers de thème. `fichiers` associe un nom de fichier
 * (par exemple « python-base.json ») à son contenu déjà lu en JSON.
 * Renvoie la liste des erreurs, chacune sur une ligne lisible.
 */
export function validerFichiers(fichiers: Record<string, unknown>): string[] {
  const erreurs: string[] = []
  const ids = new Map<string, string>()
  const themes = new Map<string, string>()

  const noms = Object.keys(fichiers)
  if (noms.length === 0) erreurs.push('aucun fichier de questions trouvé dans questions/')

  for (const nom of noms) {
    const f = fichiers[nom]
    if (!estObjet(f)) {
      erreurs.push(`${nom} : le fichier doit contenir un objet { theme, titre, questions }`)
      continue
    }
    for (const cle of Object.keys(f)) {
      if (!CLES_FICHIER.has(cle)) erreurs.push(`${nom} : clé inconnue « ${cle} »`)
    }
    if (!estTexte(f.theme)) {
      erreurs.push(`${nom} : theme manquant`)
    } else {
      const attendu = nom.replace(/^.*[\\/]/, '').replace(/\.json$/, '')
      if (f.theme !== attendu) erreurs.push(`${nom} : theme « ${f.theme} » différent du nom du fichier`)
      const autre = themes.get(f.theme)
      if (autre) erreurs.push(`${nom} : theme « ${f.theme} » déjà utilisé par ${autre}`)
      themes.set(f.theme, nom)
    }
    if (!estTexte(f.titre)) erreurs.push(`${nom} : titre manquant`)
    if (!Array.isArray(f.questions) || f.questions.length === 0) {
      erreurs.push(`${nom} : questions doit être une liste non vide`)
      continue
    }
    f.questions.forEach((q, i) => {
      const id = estObjet(q) && estTexte(q.id) ? q.id : `#${i + 1}`
      for (const pb of problemesQuestion(q)) erreurs.push(`${nom}, question ${id} : ${pb}`)
      if (estObjet(q) && estTexte(q.id)) {
        const deja = ids.get(q.id)
        if (deja) erreurs.push(`${nom}, question ${q.id} : id en double (déjà dans ${deja})`)
        else ids.set(q.id, nom)
      }
    })
  }
  return erreurs
}
