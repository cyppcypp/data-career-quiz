// Déroulé d'une séance : la file des questions, et la réapparition
// d'une question ratée, une seule fois, à la fin de la même séance.

export interface Etape {
  id: string
  /** Vrai pour le second passage d'une question ratée. */
  repetition: boolean
}

export interface Reponse {
  id: string
  juste: boolean
  repetition: boolean
}

export interface Seance {
  /** « revision » : compte pour les boîtes. « entrainement » : questions difficiles, sans effet sur les boîtes. */
  mode: 'revision' | 'entrainement'
  file: Etape[]
  position: number
  reponses: Reponse[]
}

export function creerSeance(ids: string[], mode: Seance['mode'] = 'revision'): Seance {
  return { mode, file: ids.map((id) => ({ id, repetition: false })), position: 0, reponses: [] }
}

export function etapeCourante(s: Seance): Etape | undefined {
  return s.file[s.position]
}

export function estTerminee(s: Seance): boolean {
  return s.position >= s.file.length
}

/** Enregistre la réponse à l'étape courante et passe à la suivante. */
export function enregistrer(s: Seance, juste: boolean): Seance {
  const etape = etapeCourante(s)
  if (!etape) return s
  const file = [...s.file]
  if (!juste && !etape.repetition) file.push({ id: etape.id, repetition: true })
  return {
    ...s,
    file,
    position: s.position + 1,
    reponses: [...s.reponses, { id: etape.id, juste, repetition: etape.repetition }],
  }
}

export interface Bilan {
  score: number
  total: number
  /** Questions ratées au premier passage, dans l'ordre de la séance. */
  ratees: string[]
}

/** Le score compte le premier passage de chaque question. */
export function bilan(s: Seance): Bilan {
  const premieres = s.reponses.filter((r) => !r.repetition)
  return {
    score: premieres.filter((r) => r.juste).length,
    total: premieres.length,
    ratees: premieres.filter((r) => !r.juste).map((r) => r.id),
  }
}
