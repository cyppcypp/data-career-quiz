import { describe, expect, it } from 'vitest'
import {
  ajouterJours,
  choisirSeance,
  ecartJours,
  estJour,
  jourDe,
  noterReponse,
  nouvellesRestantes,
  ordreNouvelles,
  plusDifficiles,
  questionsDues,
  repondre,
  semaine,
  statsParTheme,
  type Carte,
  type Progression,
  type QuestionRef,
} from './srs'
import { progressionVide } from './storage'

const J = '2026-12-15'

function carte(boite: Carte['boite'], due: string, extra: Partial<Carte> = {}): Carte {
  return { boite, due, bonnes: 0, mauvaises: 0, vue: '2026-12-01', ...extra }
}

function prog(cartes: Record<string, Carte> = {}, extra: Partial<Progression> = {}): Progression {
  return { ...progressionVide(J), cartes, ...extra }
}

describe('dates', () => {
  it('compte en jours entiers, à l’heure locale', () => {
    expect(jourDe(new Date(2026, 11, 15, 22, 0))).toBe('2026-12-15')
    expect(jourDe(new Date(2026, 11, 15, 23, 59))).toBe('2026-12-15')
    expect(jourDe(new Date(2026, 11, 16, 0, 1))).toBe('2026-12-16')
  })

  it('ajoute des jours en passant les mois, les années et les années bissextiles', () => {
    expect(ajouterJours('2026-12-31', 1)).toBe('2027-01-01')
    expect(ajouterJours('2028-02-28', 1)).toBe('2028-02-29')
    expect(ajouterJours('2026-03-28', 30)).toBe('2026-04-27')
    expect(ecartJours('2026-12-15', '2027-01-14')).toBe(30)
  })

  it('reconnaît les dates valides', () => {
    expect(estJour('2026-12-15')).toBe(true)
    expect(estJour('2026-02-30')).toBe(false)
    expect(estJour('15/12/2026')).toBe(false)
    expect(estJour(20261215)).toBe(false)
  })

  it('donne la semaine du lundi au dimanche', () => {
    // 15 décembre 2026 : un mardi
    expect(semaine('2026-12-15')).toEqual([
      '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20',
    ])
    expect(semaine('2026-12-20')[0]).toBe('2026-12-14')
    expect(semaine('2026-12-21')[0]).toBe('2026-12-21')
  })
})

describe('boîtes de Leitner', () => {
  it('une question nouvelle entre en boîte 1, à revoir demain, même avec une bonne réponse', () => {
    expect(repondre(undefined, true, J)).toMatchObject({ boite: 1, due: '2026-12-16', bonnes: 1, mauvaises: 0 })
    expect(repondre(undefined, false, J)).toMatchObject({ boite: 1, due: '2026-12-16', bonnes: 0, mauvaises: 1 })
  })

  it('une bonne réponse fait monter d’une boîte avec les délais 1, 3, 7, 14, 30 jours', () => {
    let c = repondre(undefined, true, J)
    const attendus = [
      [2, 3],
      [3, 7],
      [4, 14],
      [5, 30],
      [5, 30],
    ]
    for (const [boite, delai] of attendus) {
      c = repondre(c, true, J)
      expect(c.boite).toBe(boite)
      expect(c.due).toBe(ajouterJours(J, delai))
    }
    expect(c.bonnes).toBe(6)
  })

  it('une mauvaise réponse ramène en boîte 1, à revoir demain', () => {
    const c = repondre(carte(4, J, { bonnes: 5 }), false, J)
    expect(c).toMatchObject({ boite: 1, due: '2026-12-16', bonnes: 5, mauvaises: 1, vue: J })
  })

  it('une réponse donnée à 22 h revient dès le lendemain', () => {
    const jour = jourDe(new Date(2026, 11, 15, 22, 0))
    const c = repondre(undefined, true, jour)
    expect(questionsDues([{ id: 'a', theme: 't', niveau: 1 }], { a: c }, '2026-12-16')).toHaveLength(1)
    expect(questionsDues([{ id: 'a', theme: 't', niveau: 1 }], { a: c }, '2026-12-15')).toHaveLength(0)
  })
})

describe('noterReponse', () => {
  it('compte les nouvelles du jour, remet le compteur à zéro le lendemain, et marque le jour joué', () => {
    let p = prog({}, { nouvelles: { jour: '2026-12-14', nombre: 10 } })
    expect(nouvellesRestantes(p, J)).toBe(10)
    p = noterReponse(p, 'a', true, J)
    p = noterReponse(p, 'b', false, J)
    expect(p.nouvelles).toEqual({ jour: J, nombre: 2 })
    expect(nouvellesRestantes(p, J)).toBe(8)
    expect(p.jours).toEqual([J])
    // Une question déjà vue ne compte pas comme nouvelle.
    p = noterReponse(p, 'a', true, J)
    expect(p.nouvelles.nombre).toBe(2)
    expect(p.cartes.a.boite).toBe(2)
  })

  it('ne modifie pas la progression d’origine', () => {
    const p = prog()
    noterReponse(p, 'a', true, J)
    expect(p.cartes).toEqual({})
    expect(p.jours).toEqual([])
  })
})

// 3 thèmes, niveaux mélangés, dans l'ordre des fichiers
const Q: QuestionRef[] = [
  { id: 'py1', theme: 'py', niveau: 1 },
  { id: 'py2', theme: 'py', niveau: 2 },
  { id: 'py3', theme: 'py', niveau: 1 },
  { id: 'py4', theme: 'py', niveau: 3 },
  { id: 'pd1', theme: 'pd', niveau: 2 },
  { id: 'pd2', theme: 'pd', niveau: 1 },
  { id: 'ml1', theme: 'ml', niveau: 1 },
  { id: 'ml2', theme: 'ml', niveau: 1 },
  { id: 'ml3', theme: 'ml', niveau: 1 },
  { id: 'ml4', theme: 'ml', niveau: 2 },
]

describe('choix des questions', () => {
  it('ordonne les nouvelles par niveau, puis en alternant les thèmes', () => {
    expect(ordreNouvelles(Q, {}).map((q) => q.id)).toEqual([
      'py1', 'pd2', 'ml1', 'py3', 'ml2', 'ml3', // niveau 1
      'pd1', 'py2', 'ml4', // niveau 2 : pd, le moins vu, passe d'abord
      'py4', // niveau 3
    ])
  })

  it('les questions déjà vues ne sont plus nouvelles', () => {
    expect(ordreNouvelles(Q, { py1: carte(1, '2027-01-01'), ml1: carte(2, '2027-01-01') }).map((q) => q.id).slice(0, 3)).toEqual([
      'pd2', 'py3', 'ml2',
    ])
  })

  it('ne donne pas plus de poids aux premiers thèmes, jour après jour', () => {
    // 6 thèmes de 20 questions de niveau 1 ; 10 nouvelles par jour pendant 6 jours
    const themes = ['a', 'b', 'c', 'd', 'e', 'f']
    const qs: QuestionRef[] = themes.flatMap((t) => Array.from({ length: 20 }, (_, i) => ({ id: `${t}${i}`, theme: t, niveau: 1 })))
    let p = prog()
    let jour = J
    for (let d = 0; d < 6; d++) {
      for (const q of ordreNouvelles(qs, p.cartes).slice(0, 10)) {
        p = noterReponse(p, q.id, true, jour)
      }
      const parTheme = themes.map((t) => Object.keys(p.cartes).filter((id) => id.startsWith(t)).length)
      expect(Math.max(...parTheme) - Math.min(...parTheme)).toBeLessThanOrEqual(1)
      jour = ajouterJours(jour, 1)
    }
    expect(Object.keys(p.cartes)).toHaveLength(60)
  })

  it('un thème vide au niveau 1 rattrape les autres au niveau 2, puis on alterne', () => {
    const qs: QuestionRef[] = [
      { id: 'a1', theme: 'a', niveau: 1 }, { id: 'a2', theme: 'a', niveau: 1 },
      { id: 'a3', theme: 'a', niveau: 2 }, { id: 'a4', theme: 'a', niveau: 2 },
      { id: 'b1', theme: 'b', niveau: 2 }, { id: 'b2', theme: 'b', niveau: 2 }, { id: 'b3', theme: 'b', niveau: 2 },
    ]
    expect(ordreNouvelles(qs, {}).map((q) => q.id)).toEqual(['a1', 'a2', 'b1', 'b2', 'a3', 'b3', 'a4'])
  })

  it('prend les dues d’abord, les plus en retard en premier', () => {
    const cartes = {
      py4: carte(3, '2026-12-15'),
      pd1: carte(1, '2026-12-01'),
      ml4: carte(2, '2026-12-10'),
      py2: carte(5, '2026-12-16'), // pas encore due
    }
    const s = choisirSeance(Q, prog(cartes), J)
    expect(s.map((q) => q.id).slice(0, 3)).toEqual(['pd1', 'ml4', 'py4'])
    expect(s.map((q) => q.id)).not.toContain('py2')
    // puis complète avec des nouvelles, jusqu'à 10 questions au plus
    // pd et ml (1 vue chacun) passent avant py (2 vues)
    expect(s.map((q) => q.id).slice(3)).toEqual(['pd2', 'ml1', 'py1', 'ml2', 'py3', 'ml3'])
  })

  it('à retard égal, la boîte la plus basse passe d’abord', () => {
    const cartes = { py1: carte(4, '2026-12-10'), py2: carte(1, '2026-12-10') }
    expect(questionsDues(Q, cartes, J).map((q) => q.id)).toEqual(['py2', 'py1'])
  })

  it('une séance fait 10 questions au plus, même avec plus de 10 dues', () => {
    const beaucoup: QuestionRef[] = Array.from({ length: 25 }, (_, i) => ({ id: `q${i}`, theme: 't', niveau: 1 }))
    const cartes = Object.fromEntries(beaucoup.map((q, i) => [q.id, carte(1, ajouterJours(J, -i))]))
    const s = choisirSeance(beaucoup, prog(cartes), J)
    expect(s).toHaveLength(10)
    expect(s[0].id).toBe('q24') // la plus en retard
  })

  it('limite les nouvelles à 10 par jour, ou au réglage choisi', () => {
    const beaucoup: QuestionRef[] = Array.from({ length: 30 }, (_, i) => ({ id: `q${i}`, theme: 't', niveau: 1 }))
    expect(choisirSeance(beaucoup, prog(), J)).toHaveLength(10)
    expect(choisirSeance(beaucoup, prog({}, { nouvelles: { jour: J, nombre: 7 } }), J)).toHaveLength(3)
    expect(choisirSeance(beaucoup, prog({}, { nouvelles: { jour: J, nombre: 10 } }), J)).toHaveLength(0)
    expect(choisirSeance(beaucoup, prog({}, { reglages: { nouvellesParJour: 5 } }), J)).toHaveLength(5)
  })

  it('après une séance de 10 nouvelles, « Encore 10 » ne propose que des dues (ici aucune) : Tu es à jour', () => {
    const beaucoup: QuestionRef[] = Array.from({ length: 30 }, (_, i) => ({ id: `q${i}`, theme: 't', niveau: 1 }))
    let p = prog()
    for (const q of choisirSeance(beaucoup, p, J)) p = noterReponse(p, q.id, Math.random() < 0.5, J)
    expect(choisirSeance(beaucoup, p, J)).toEqual([])
    // Le lendemain : les 10 vues sont dues, sans place pour des nouvelles.
    const demain = choisirSeance(beaucoup, p, ajouterJours(J, 1))
    expect(demain).toHaveLength(10)
    expect(demain.every((q) => p.cartes[q.id])).toBe(true)
  })

  it('les plus difficiles : boîte basse, puis le plus d’erreurs', () => {
    const cartes = {
      py1: carte(5, '2027-01-01', { mauvaises: 9 }),
      py2: carte(1, '2026-12-16', { mauvaises: 1 }),
      py3: carte(1, '2026-12-16', { mauvaises: 3 }),
      pd1: carte(2, '2026-12-17', { mauvaises: 0 }),
    }
    expect(plusDifficiles(Q, cartes).map((q) => q.id)).toEqual(['py3', 'py2', 'pd1', 'py1'])
  })
})

describe('statistiques', () => {
  it('la progression d’un thème est la part de ses questions en boîte 5', () => {
    const s = statsParTheme(Q, { py1: carte(5, J), py2: carte(5, J), py3: carte(2, J), ml1: carte(1, J) })
    expect(s.find((t) => t.theme === 'py')).toEqual({ theme: 'py', total: 4, vues: 3, maitrisees: 2, progression: 0.5 })
    expect(s.find((t) => t.theme === 'pd')?.progression).toBe(0)
    expect(s.map((t) => t.theme)).toEqual(['py', 'pd', 'ml'])
  })
})
