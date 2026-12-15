// Contenu : les fichiers questions/*.json, importés au build.
// Leur structure est vérifiée par vite.config.ts (validate.ts) avant même la compilation.

import type { Question, ThemeFile } from './validate'

export interface QuestionApp extends Question {
  theme: string
}

export interface Theme {
  theme: string
  titre: string
}

/** Ordre des thèmes du cahier des charges ; un thème ajouté plus tard se place à la fin. */
const ORDRE = ['python-base', 'pandas-numpy', 'ml-bases', 'ml-modeles', 'ml-cas', 'deep-learning']

const fichiers = Object.values(
  import.meta.glob<ThemeFile>('../questions/*.json', { eager: true, import: 'default' }),
).sort((a, b) => {
  const ia = ORDRE.indexOf(a.theme)
  const ib = ORDRE.indexOf(b.theme)
  return (ia < 0 ? ORDRE.length : ia) - (ib < 0 ? ORDRE.length : ib) || a.theme.localeCompare(b.theme)
})

export const THEMES: Theme[] = fichiers.map((f) => ({ theme: f.theme, titre: f.titre }))

export const QUESTIONS: QuestionApp[] = fichiers.flatMap((f) =>
  f.questions.map((q) => ({ ...q, theme: f.theme })),
)

export const PAR_ID = new Map(QUESTIONS.map((q) => [q.id, q]))

export function titreTheme(theme: string): string {
  return THEMES.find((t) => t.theme === theme)?.titre ?? theme
}
