import { describe, expect, it } from 'vitest'
import { bilan, creerSeance, enregistrer, estTerminee, etapeCourante } from './session'

function jouer(ids: string[], reponses: boolean[]) {
  let s = creerSeance(ids)
  const vues: string[] = []
  for (const juste of reponses) {
    vues.push(etapeCourante(s)!.id + (etapeCourante(s)!.repetition ? '*' : ''))
    s = enregistrer(s, juste)
  }
  return { s, vues }
}

describe('réapparition après une erreur', () => {
  it('une question ratée revient une fois, à la fin de la séance', () => {
    const { s, vues } = jouer(['a', 'b', 'c'], [true, false, true, true])
    expect(vues).toEqual(['a', 'b', 'c', 'b*'])
    expect(estTerminee(s)).toBe(true)
  })

  it('ratée une seconde fois, elle ne revient pas encore', () => {
    const { s, vues } = jouer(['a', 'b'], [false, true, false])
    expect(vues).toEqual(['a', 'b', 'a*'])
    expect(estTerminee(s)).toBe(true)
  })

  it('plusieurs erreurs reviennent dans l’ordre où elles ont été faites', () => {
    const { s, vues } = jouer(['a', 'b', 'c'], [false, true, false, true, true])
    expect(vues).toEqual(['a', 'b', 'c', 'a*', 'c*'])
    expect(estTerminee(s)).toBe(true)
  })

  it('sans erreur, la séance s’arrête après la dernière question', () => {
    const { s } = jouer(['a', 'b'], [true, true])
    expect(estTerminee(s)).toBe(true)
    expect(s.file).toHaveLength(2)
  })
})

describe('bilan', () => {
  it('compte le premier passage et liste les notions ratées', () => {
    const { s } = jouer(['a', 'b', 'c'], [false, true, false, true, false])
    expect(bilan(s)).toEqual({ score: 1, total: 3, ratees: ['a', 'c'] })
  })
})
