import { describe, expect, it } from 'vitest'
import {
  ajouterJours,
  choisirEntrainement,
  choisirSeance,
  ecartJours,
  estJour,
  jourDe,
  melanger,
  noterReponse,
  ordreNouvelles,
  plusDifficiles,
  questionsDues,
  repondre,
  semaine,
  serie,
  statsGlobales,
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

/** Générateur pseudo-aléatoire reproductible, pour des tests qui ne dépendent pas du hasard. */
function graine(n: number): () => number {
  let x = n
  return () => {
    x = (x * 1664525 + 1013904223) % 4294967296
    return x / 4294967296
  }
}

const ids = (qs: QuestionRef[]) => qs.map((q) => q.id)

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
  it('une question nouvelle réussie va en boîte 2 (revue dans 3 jours), ratée en boîte 1 (demain)', () => {
    expect(repondre(undefined, true, J)).toMatchObject({ boite: 2, due: '2026-12-18', bonnes: 1, mauvaises: 0 })
    expect(repondre(undefined, false, J)).toMatchObject({ boite: 1, due: '2026-12-16', bonnes: 0, mauvaises: 1 })
  })

  it('une bonne réponse fait monter d’une boîte avec les délais 1, 3, 7, 14, 30 jours', () => {
    let c = repondre(undefined, true, J)
    expect(c.boite).toBe(2)
    const attendus = [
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
    expect(c.bonnes).toBe(5)
  })

  it('une mauvaise réponse ramène en boîte 1, à revoir demain', () => {
    const c = repondre(carte(4, J, { bonnes: 5 }), false, J)
    expect(c).toMatchObject({ boite: 1, due: '2026-12-16', bonnes: 5, mauvaises: 1, vue: J })
  })

  it('une réponse donnée à 22 h revient au bon jour', () => {
    const jour = jourDe(new Date(2026, 11, 15, 22, 0))
    const c = repondre(undefined, false, jour)
    expect(questionsDues([{ id: 'a', theme: 't', niveau: 1 }], { a: c }, '2026-12-16')).toHaveLength(1)
    expect(questionsDues([{ id: 'a', theme: 't', niveau: 1 }], { a: c }, '2026-12-15')).toHaveLength(0)
  })
})

describe('noterReponse', () => {
  it('met la carte à jour et marque le jour comme joué', () => {
    let p = prog()
    p = noterReponse(p, 'a', true, J)
    p = noterReponse(p, 'b', false, J)
    expect(p.jours).toEqual([J])
    expect(p.cartes.a.boite).toBe(2)
    expect(p.cartes.b.boite).toBe(1)
    p = noterReponse(p, 'a', true, J)
    expect(p.cartes.a.boite).toBe(3)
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

  it('mélange les nouvelles sans changer le niveau d’abord, ni la liste', () => {
    const a = ordreNouvelles(Q, {}, graine(1))
    expect(ids(a).sort()).toEqual(ids(Q).sort())
    expect(a.slice(0, 6).every((q) => q.niveau === 1)).toBe(true)
    const autres = [2, 3, 4, 5].map((n) => ids(ordreNouvelles(Q, {}, graine(n))).join())
    expect(new Set([ids(a).join(), ...autres]).size).toBeGreaterThan(1)
  })

  it('à retard égal, la boîte la plus basse passe d’abord', () => {
    const cartes = { py1: carte(4, '2026-12-10'), py2: carte(1, '2026-12-10') }
    expect(ids(questionsDues(Q, cartes, J))).toEqual(['py2', 'py1'])
  })
})

/** n questions q0, q1, ... d'un même thème et niveau. */
function pool(n: number, depart = 0): QuestionRef[] {
  return Array.from({ length: n }, (_, i) => ({ id: `q${depart + i}`, theme: 't', niveau: 1 }))
}

describe('séance : surtout des nouvelles, quelques révisions', () => {
  it('3 révisions (les plus en retard) et 7 nouvelles sur 10', () => {
    const qs = pool(30)
    const cartes = Object.fromEntries(pool(5).map((q, i) => [q.id, carte(1, ajouterJours(J, -i))]))
    const s = choisirSeance(qs, prog(cartes), J, 10, graine(1))
    expect(s).toHaveLength(10)
    const vues = s.filter((q) => cartes[q.id])
    expect(ids(vues).sort()).toEqual(['q2', 'q3', 'q4']) // les plus en retard
    expect(s.filter((q) => !cartes[q.id])).toHaveLength(7)
  })

  it('sans rien à revoir : 10 nouvelles', () => {
    const s = choisirSeance(pool(30), prog(), J, 10, graine(1))
    expect(s).toHaveLength(10)
    expect(new Set(ids(s)).size).toBe(10)
  })

  it('peu de nouvelles : les révisions prennent la place', () => {
    const qs = pool(18)
    const cartes = Object.fromEntries(pool(15).map((q, i) => [q.id, carte(1, ajouterJours(J, -i))]))
    const s = choisirSeance(qs, prog(cartes), J, 10, graine(1))
    expect(s).toHaveLength(10)
    expect(s.filter((q) => !cartes[q.id])).toHaveLength(3) // les 3 seules nouvelles
    expect(s.filter((q) => cartes[q.id])).toHaveLength(7)
  })

  it('beaucoup de révisions en retard : la moitié de la séance', () => {
    const qs = pool(60)
    const cartes = Object.fromEntries(pool(25).map((q, i) => [q.id, carte(1, ajouterJours(J, -i))]))
    const s = choisirSeance(qs, prog(cartes), J, 10, graine(1))
    expect(s.filter((q) => cartes[q.id])).toHaveLength(5)
    expect(s.filter((q) => !cartes[q.id])).toHaveLength(5)
  })

  it('plus rien de nouveau : seulement des révisions, sans plafond du jour', () => {
    const qs = pool(12)
    const cartes = Object.fromEntries(qs.map((q, i) => [q.id, carte(1, ajouterJours(J, -i))]))
    expect(choisirSeance(qs, prog(cartes), J, 10, graine(1))).toHaveLength(10)
    expect(choisirSeance(qs, prog({ q0: carte(1, J), q1: carte(1, J) }), J, 2, graine(1))).toHaveLength(2)
  })

  it('tout est vu et rien n’est à revoir : séance vide (Tu es à jour)', () => {
    const qs = pool(5)
    const cartes = Object.fromEntries(qs.map((q) => [q.id, carte(3, ajouterJours(J, 7))]))
    expect(choisirSeance(qs, prog(cartes), J, 10, graine(1))).toEqual([])
  })

  it('respecte la taille de séance du réglage', () => {
    const p = prog({}, { reglages: { parSeance: 20 } })
    expect(choisirSeance(pool(50), p, J, undefined, graine(1))).toHaveLength(20)
  })

  it('« Encore 10 » redonne tout de suite 10 autres nouvelles, sans limite du jour', () => {
    const qs = pool(40)
    let p = prog()
    const vues = new Set<string>()
    for (let i = 0; i < 4; i++) {
      const s = choisirSeance(qs, p, J, 10, graine(i + 1))
      expect(s).toHaveLength(10)
      for (const q of s) {
        expect(vues.has(q.id)).toBe(false) // jamais deux fois la même, le même jour
        vues.add(q.id)
        p = noterReponse(p, q.id, true, J)
      }
    }
    expect(vues.size).toBe(40)
    expect(choisirSeance(qs, p, J, 10, graine(9))).toEqual([]) // et là seulement : à jour
  })

  it('le lendemain d’une séance 9/10 : l’erreur revient, avec surtout des nouvelles', () => {
    const qs = pool(40)
    let p = prog()
    const hier = choisirSeance(qs, p, J, 10, graine(1))
    hier.forEach((q, i) => {
      p = noterReponse(p, q.id, i !== 0, J)
    })
    const rate = hier[0].id
    const demain = choisirSeance(qs, p, ajouterJours(J, 1), 10, graine(2))
    expect(demain).toHaveLength(10)
    expect(ids(demain)).toContain(rate)
    const dejaVues = demain.filter((q) => p.cartes[q.id])
    expect(ids(dejaVues)).toEqual([rate]) // les 9 réussies ne reviennent que dans 3 jours
    expect(demain.filter((q) => !p.cartes[q.id])).toHaveLength(9)
  })

  it('une semaine de séances : les nouvelles se suivent, les révisions reviennent aux bons jours', () => {
    const qs = pool(100)
    let p = prog()
    let jour = J
    const vuesParJour: string[][] = []
    for (let d = 0; d < 7; d++) {
      const s = choisirSeance(qs, p, jour, 10, graine(d + 1))
      vuesParJour.push(ids(s))
      for (const q of s) p = noterReponse(p, q.id, true, jour)
      jour = ajouterJours(jour, 1)
    }
    // Jours 1 et 2 : que des nouvelles, séances sans aucune question en commun.
    expect(vuesParJour[0].filter((id) => vuesParJour[1].includes(id))).toEqual([])
    // Jour 4 : les questions du jour 1 (boîte 2, 3 jours) sont revenues, mais pas toutes.
    const jour4 = vuesParJour[3]
    const revues = jour4.filter((id) => vuesParJour[0].includes(id))
    expect(revues.length).toBe(3)
    // Tout au long de la semaine, au moins la moitié des questions sont nouvelles.
    for (const ids_ of vuesParJour) {
      const deja = ids_.filter((id) => vuesParJour.slice(0, vuesParJour.indexOf(ids_)).some((v) => v.includes(id)))
      expect(deja.length).toBeLessThanOrEqual(5)
    }
  })

  it('deux tirages différents ne donnent pas la même séance', () => {
    const qs = pool(60)
    const tirages = [1, 2, 3, 4, 5].map((n) => ids(choisirSeance(qs, prog(), J, 10, graine(n))).join())
    expect(new Set(tirages).size).toBeGreaterThan(1)
  })
})

describe('mélange', () => {
  it('garde les mêmes éléments et ne modifie pas la liste d’origine', () => {
    const a = [1, 2, 3, 4, 5, 6]
    const m = melanger(a, graine(3))
    expect([...m].sort()).toEqual(a)
    expect(a).toEqual([1, 2, 3, 4, 5, 6])
  })
})

describe('entraînement quand tout est à jour', () => {
  it('tire 10 questions au hasard parmi les 30 plus difficiles', () => {
    const qs = pool(60)
    const cartes = Object.fromEntries(qs.map((q, i) => [q.id, carte(i < 30 ? 1 : 4, ajouterJours(J, 5), { mauvaises: i < 30 ? 2 : 0 })]))
    const difficiles = new Set(ids(qs.slice(0, 30)))
    const a = choisirEntrainement(qs, cartes, 10, graine(1))
    const b = choisirEntrainement(qs, cartes, 10, graine(2))
    expect(a).toHaveLength(10)
    expect(a.every((q) => difficiles.has(q.id))).toBe(true)
    expect(ids(a)).not.toEqual(ids(b))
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
  it('la progression d’un thème avance avec les boîtes : somme des boîtes / (5 × questions)', () => {
    const s = statsParTheme(Q, { py1: carte(5, J), py2: carte(5, J), py3: carte(2, J), ml1: carte(1, J) })
    // py : (5 + 5 + 2 + 0) / (5 × 4) = 0.6
    expect(s.find((t) => t.theme === 'py')).toEqual({ theme: 'py', total: 4, vues: 3, maitrisees: 2, progression: 0.6 })
    expect(s.find((t) => t.theme === 'pd')?.progression).toBe(0)
    expect(s.map((t) => t.theme)).toEqual(['py', 'pd', 'ml'])
  })

  it('la barre bouge dès la première bonne réponse', () => {
    const p = noterReponse(prog(), 'py1', true, J)
    const py = statsParTheme(Q, p.cartes).find((t) => t.theme === 'py')!
    expect(py.progression).toBeGreaterThan(0)
  })

  it('chiffres globaux : vues, maîtrisées, bonnes réponses', () => {
    const g = statsGlobales(Q, {
      py1: carte(5, J, { bonnes: 4, mauvaises: 1 }),
      py2: carte(2, J, { bonnes: 1, mauvaises: 2 }),
    })
    expect(g).toMatchObject({ total: 10, vues: 2, maitrisees: 1, reussite: 5 / 8 })
    expect(g.progression).toBeCloseTo(7 / 50)
    expect(statsGlobales(Q, {}).reussite).toBeNull()
  })

  it('série : jours de suite, jusqu’à aujourd’hui ou hier', () => {
    expect(serie([], J)).toBe(0)
    expect(serie(['2026-12-13', '2026-12-14', '2026-12-15'], J)).toBe(3)
    expect(serie(['2026-12-13', '2026-12-14'], J)).toBe(2) // pas encore joué aujourd'hui
    expect(serie(['2026-12-10', '2026-12-14', '2026-12-15'], J)).toBe(2)
    expect(serie(['2026-12-10'], J)).toBe(0)
  })
})
