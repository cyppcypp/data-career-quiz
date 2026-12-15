import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { validerFichiers } from './validate'

function lireQuestions(): Record<string, unknown> {
  const f: Record<string, unknown> = {}
  for (const nom of readdirSync('questions').filter((n) => n.endsWith('.json'))) {
    f[nom] = JSON.parse(readFileSync('questions/' + nom, 'utf8'))
  }
  return f
}

const base = {
  id: 'x-001',
  type: 'qcm',
  niveau: 1,
  enonce: 'Question ?',
  choix: ['a', 'b', 'c', 'd'],
  bonne: 0,
  explication: 'Parce que.',
}

function fichier(...questions: object[]) {
  return { 'x.json': { theme: 'x', titre: 'X', questions } }
}

describe('validation des questions', () => {
  it('les fichiers du dépôt sont valides', () => {
    expect(validerFichiers(lireQuestions())).toEqual([])
  })

  it('détecte les erreurs courantes', () => {
    const erreurs = validerFichiers(
      fichier(
        base,
        { ...base }, // id en double
        { ...base, id: 'x-002', bonne: 4 },
        { ...base, id: 'x-003', type: 'vrai-faux', choix: ['Oui', 'Non'] },
        { ...base, id: 'x-004', type: 'code-sortie' },
        { ...base, id: 'x-005', type: 'code-completer', code: 'print(1)' },
        { ...base, id: 'x-006', pourquoi_faux: { '0': 'c’est la bonne', '9': 'aucun choix' } },
        { ...base, id: 'x-007', niveau: 4, choix: ['a', 'a', 'b', 'c'] },
        { ...base, id: 'x-008', explications: 'faute de frappe' },
        { ...base, id: 'x-009', donnees: 'a  b\n' + 'x'.repeat(39) },
        { ...base, id: 'x-010', donnees: Array.from({ length: 9 }, () => 'l').join('\n') },
        { ...base, id: 'x-011', type: 'code-sortie', code: 'print(1)', donnees: 'a' },
        { ...base, id: 'x-012', donnees: 'a\tb' },
        { ...base, id: 'x-013', type: 'vrai-faux', choix: ['Vrai', 'Faux'], donnees: 'a  b\n1  2' },
      ),
    ).join('\n')
    expect(erreurs).toMatch(/x-001 : id en double/)
    expect(erreurs).toMatch(/x-002 : bonne = 4 hors limites/)
    expect(erreurs).toMatch(/x-003 : vrai-faux/)
    expect(erreurs).toMatch(/x-004 : code obligatoire/)
    expect(erreurs).toMatch(/x-005 : code-completer sans trou/)
    expect(erreurs).toMatch(/x-006 : pourquoi_faux : clé « 0 » désigne la bonne réponse/)
    expect(erreurs).toMatch(/x-006 : pourquoi_faux : clé « 9 »/)
    expect(erreurs).toMatch(/x-007 : niveau 4/)
    expect(erreurs).toMatch(/x-007 : deux choix identiques/)
    expect(erreurs).toMatch(/x-008 : clé inconnue « explications »/)
    expect(erreurs).toMatch(/x-009 : donnees : ligne 2 de 39 caractères/)
    expect(erreurs).toMatch(/x-010 : donnees : 9 lignes/)
    expect(erreurs).toMatch(/x-011 : donnees réservé aux types qcm et vrai-faux/)
    expect(erreurs).toMatch(/x-012 : donnees : tabulation/)
    expect(erreurs).not.toMatch(/x-013/)
  })

  it('vérifie que le thème correspond au nom du fichier', () => {
    expect(validerFichiers({ 'y.json': { theme: 'x', titre: 'X', questions: [base] } })[0]).toMatch(/différent du nom/)
  })
})
