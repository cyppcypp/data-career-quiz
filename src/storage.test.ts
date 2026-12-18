import { describe, expect, it } from 'vitest'
import { noterReponse } from './srs'
import {
  charger,
  CLE,
  enregistrer,
  lireFichierImporte,
  migrer,
  progressionVide,
  rappelExport,
  texteExport,
  VERSION,
} from './storage'

const J = '2026-12-15'

class Memoire implements Storage {
  private m = new Map<string, string>()
  get length() {
    return this.m.size
  }
  clear() {
    this.m.clear()
  }
  getItem(k: string) {
    return this.m.get(k) ?? null
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null
  }
  removeItem(k: string) {
    this.m.delete(k)
  }
  setItem(k: string, v: string) {
    this.m.set(k, v)
  }
}

describe('sauvegarde', () => {
  it('enregistre puis recharge la même progression', () => {
    const s = new Memoire()
    const p = noterReponse(progressionVide(J), 'py-001', true, J)
    enregistrer(s, p)
    expect(charger(s, J)).toEqual(p)
  })

  it('démarre à vide sans sauvegarde, et met de côté une sauvegarde illisible', () => {
    const s = new Memoire()
    expect(charger(s, J)).toEqual(progressionVide(J))
    s.setItem(CLE, '{pas du json')
    expect(charger(s, J)).toEqual(progressionVide(J))
    expect(s.getItem('dcq-progression-illisible')).toBe('{pas du json')
  })

  it('migre des données sans numéro de version', () => {
    const { version: _v, ...sansVersion } = progressionVide(J)
    expect(migrer(sansVersion as Record<string, unknown>).version).toBe(VERSION)
  })

  it('migre une sauvegarde de la version 1 : cartes gardées, limite par jour supprimée', () => {
    const v1 = {
      version: 1,
      cartes: { 'py-001': { boite: 3, due: '2026-12-20', vue: '2026-12-13', bonnes: 4, mauvaises: 1 } },
      jours: ['2026-12-13', '2026-12-14'],
      nouvelles: { jour: '2026-12-14', nombre: 10 },
      reglages: { nouvellesParJour: 15 },
      dernierExport: null,
      creeLe: '2026-12-13',
    }
    const p = lireFichierImporte(JSON.stringify(v1))
    expect(p.version).toBe(VERSION)
    expect(p.cartes['py-001']).toEqual(v1.cartes['py-001'])
    expect(p.jours).toEqual(v1.jours)
    expect(p.reglages).toEqual({ parSeance: 20 })
    expect(p).not.toHaveProperty('nouvelles')
    // Le réglage par défaut d'avant (10 nouvelles par jour) devient 10 questions par séance.
    const defaut = lireFichierImporte(JSON.stringify({ ...v1, reglages: { nouvellesParJour: 10 } }))
    expect(defaut.reglages.parSeance).toBe(10)
    expect(lireFichierImporte(JSON.stringify({ ...v1, reglages: { nouvellesParJour: 5 } })).reglages.parSeance).toBe(10)
  })

  it('charge une ancienne sauvegarde du localStorage sans rien perdre', () => {
    const s = new Memoire()
    const ancienne = {
      version: 1,
      cartes: { 'py-001': { boite: 2, due: J, vue: J, bonnes: 1, mauvaises: 0 } },
      jours: [J],
      nouvelles: { jour: J, nombre: 1 },
      reglages: { nouvellesParJour: 10 },
      dernierExport: null,
      creeLe: J,
    }
    s.setItem(CLE, JSON.stringify(ancienne))
    const p = charger(s, J)
    expect(Object.keys(p.cartes)).toEqual(['py-001'])
    expect(s.getItem('dcq-progression-illisible')).toBeNull()
  })

  it('refuse une sauvegarde d’une version plus récente', () => {
    expect(() => migrer({ version: VERSION + 1 })).toThrow(/plus récente/)
  })
})

describe('import', () => {
  it('relit un export', () => {
    const p = noterReponse(progressionVide(J), 'py-001', false, J)
    expect(lireFichierImporte(texteExport(p))).toEqual(p)
  })

  it('refuse les fichiers invalides avec un message clair', () => {
    expect(() => lireFichierImporte('bonjour')).toThrow(/JSON/)
    expect(() => lireFichierImporte('[1,2]')).toThrow(/sauvegarde/)
    const p = progressionVide(J)
    const mauvais = (modif: object) => JSON.stringify({ ...p, ...modif })
    expect(() => lireFichierImporte(mauvais({ cartes: { a: { boite: 7, due: J, vue: J, bonnes: 0, mauvaises: 0 } } }))).toThrow(/boîte/)
    expect(() => lireFichierImporte(mauvais({ cartes: { a: { boite: 1, due: 'demain', vue: J, bonnes: 0, mauvaises: 0 } } }))).toThrow(/date/)
    expect(() => lireFichierImporte(mauvais({ cartes: { '<img src=x>': { boite: 1, due: J, vue: J, bonnes: 0, mauvaises: 0 } } }))).toThrow(/identifiant/)
    expect(() => lireFichierImporte(mauvais({ jours: ['hier'] }))).toThrow(/jours/)
    expect(() => lireFichierImporte(mauvais({ reglages: { parSeance: -3 } }))).toThrow(/réglages/)
  })

  it('ignore les champs inconnus', () => {
    const texte = JSON.stringify({ ...progressionVide(J), pirate: '<script>' })
    expect(lireFichierImporte(texte)).not.toHaveProperty('pirate')
  })
})

describe('rappel d’export', () => {
  it('apparaît après 14 jours sans export, pas avant, et jamais sans progression', () => {
    let p = progressionVide('2026-12-01')
    expect(rappelExport(p, J)).toBe(false)
    p = noterReponse(p, 'a', true, '2026-12-01')
    expect(rappelExport(p, '2026-12-14')).toBe(false)
    expect(rappelExport(p, '2026-12-15')).toBe(true)
    p = { ...p, dernierExport: '2026-12-10' }
    expect(rappelExport(p, J)).toBe(false)
    expect(rappelExport(p, '2026-12-24')).toBe(true)
  })
})
