import './style.css'
import { PAR_ID, QUESTIONS, THEMES, titreTheme, type QuestionApp } from './content'
import { blocCode, blocDonnees, h, texteRiche, type Enfant } from './dom'
import { bilan, creerSeance, enregistrer as enregistrerReponse, estTerminee, etapeCourante, type Seance } from './session'
import {
  choisirEntrainement,
  choisirSeance,
  jourDe,
  marquerJour,
  melanger,
  noterReponse,
  ordreNouvelles,
  questionsDues,
  semaine,
  serie,
  statsGlobales,
  statsParTheme,
  type Jour,
  type Progression,
} from './srs'
import {
  charger,
  CHOIX_SEANCE,
  enregistrer,
  lireFichierImporte,
  nomFichierExport,
  rappelExport,
  texteExport,
} from './storage'

// ---------- État ----------

const app = document.getElementById('app')!
const aujourdhui = (): Jour => jourDe(new Date())

let prog: Progression = charger(localStorage, aujourdhui())
let seance: Seance | null = null

function sauver(p: Progression): void {
  prog = p
  enregistrer(localStorage, prog)
}

// Demande au navigateur de ne pas effacer la progression quand la place manque.
navigator.storage?.persist?.().catch(() => {})

// ---------- Mise en page commune ----------

function afficher(ecran: HTMLElement): void {
  app.replaceChildren(ecran)
  window.scrollTo(0, 0)
}

function ecran(classe: string, contenu: Enfant[], actions: Enfant[] = [], haut?: Enfant): HTMLElement {
  return h(
    'main',
    { class: `screen ${classe}` },
    haut ? h('div', { class: 'topbar' }, haut) : null,
    h('div', { class: 'content' }, ...contenu),
    actions.length ? h('footer', { class: 'actions' }, ...actions) : null,
  )
}

function bouton(texte: string, action: () => void, classe = 'primary'): HTMLButtonElement {
  return h('button', { type: 'button', class: classe, on: { click: () => action() } }, texte)
}

function dateLongue(jour: Jour): string {
  const [a, m, j] = jour.split('-').map(Number)
  return new Date(a, m - 1, j).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

function pluriel(n: number, mot: string, motPluriel = mot + 's'): string {
  return `${n} ${n > 1 ? motPluriel : mot}`
}

const estCode = (q: QuestionApp) => q.type === 'code-sortie' || q.type === 'code-completer'

// ---------- Accueil ----------

function accueil(): void {
  seance = null
  const jour = aujourdhui()
  const dues = questionsDues(QUESTIONS, prog.cartes, jour).length
  const nouvelles = ordreNouvelles(QUESTIONS, prog.cartes).length
  const lettres = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

  const points = h(
    'div',
    { class: 'semaine', 'aria-label': 'Jours joués cette semaine' },
    ...semaine(jour).map((j, i) => {
      const joue = prog.jours.includes(j)
      return h(
        'div',
        { class: 'jour' + (joue ? ' joue' : '') + (j === jour ? ' aujourdhui' : '') },
        h('span', { class: 'point', 'aria-label': `${dateLongue(j)} : ${joue ? 'joué' : 'pas joué'}` }),
        h('span', { class: 'lettre', 'aria-hidden': 'true' }, lettres[i]),
      )
    }),
  )

  afficher(
    ecran(
      'accueil',
      [
        h('header', { class: 'hero' },
          h('h1', {}, 'Data Career Quiz'),
          h('p', { class: 'subtitle' }, 'Python, machine learning, deep learning'),
        ),
        h('section', { class: 'carte resume' },
          h('div', { class: 'grand-nombre' }, dues),
          h('div', {}, dues > 1 ? 'questions à revoir aujourd’hui' : 'question à revoir aujourd’hui'),
          h('div', { class: 'secondaire' },
            nouvelles > 0 ? `et ${pluriel(nouvelles, 'nouvelle')} disponible${nouvelles > 1 ? 's' : ''}` : dues === 0 ? 'Tu es à jour' : ''),
          points,
        ),
        rappelExport(prog, jour)
          ? h('button', { type: 'button', class: 'rappel', on: { click: () => reglages() } },
              'Pense à exporter ta sauvegarde',
              h('span', { class: 'chevron', 'aria-hidden': 'true' }, '›'))
          : null,
        h('nav', { class: 'liens' },
          bouton('Statistiques', stats, 'secondary'),
          bouton('Réglages', reglages, 'secondary'),
        ),
      ],
      [bouton('Commencer', commencer)],
    ),
  )
}

// ---------- Séance ----------

function commencer(): void {
  const choisies = choisirSeance(QUESTIONS, prog, aujourdhui())
  if (choisies.length === 0) return aJour()
  seance = creerSeance(choisies.map((q) => q.id))
  question()
}

function aJour(): void {
  const difficiles = choisirEntrainement(QUESTIONS, prog.cartes)
  afficher(
    ecran(
      'a-jour',
      [
        h('div', { class: 'centre' },
          h('h1', {}, 'Tu es à jour'),
          h('p', { class: 'subtitle' },
            'Tu as vu toutes les questions et rien n’est à revoir pour l’instant. Reviens demain.'),
          difficiles.length
            ? h('p', { class: 'subtitle' },
                'Tu peux t’entraîner sur des questions difficiles tirées au hasard : cela ne change pas tes révisions.')
            : null,
        ),
      ],
      [
        difficiles.length
          ? bouton('S’entraîner sur des questions difficiles', () => {
              seance = creerSeance(difficiles.map((q) => q.id), 'entrainement')
              question()
            })
          : null,
        bouton('Retour', accueil, difficiles.length ? 'secondary' : 'primary'),
      ],
    ),
  )
}

function barreProgression(s: Seance, numero: number): HTMLElement {
  const total = s.file.length
  return h('div', { class: 'progression' },
    bouton('Quitter', accueil, 'lien'),
    h('div', { class: 'barre', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(numero) },
      h('div', { class: 'rempli', style: { width: `${(numero / total) * 100}%` } })),
    h('span', { class: 'compteur' }, `${numero} sur ${total}`),
  )
}

function question(): void {
  const s = seance
  const etape = s && etapeCourante(s)
  if (!s || !etape) return accueil()
  const q = PAR_ID.get(etape.id)
  if (!q) {
    // Question retirée du contenu depuis la sauvegarde : on passe.
    seance = { ...s, position: s.position + 1, file: s.file }
    return estTerminee(seance) ? bilanSeance() : question()
  }

  // Ordre des choix mélangé à chaque affichage, sauf pour vrai ou faux.
  const ordre = q.type === 'vrai-faux' ? q.choix.map((_, i) => i) : melanger(q.choix.map((_, i) => i))
  let repondu = false

  const boutons = ordre.map((index) =>
    h('button', {
      type: 'button',
      class: 'reponse' + (estCode(q) ? ' mono' : ''),
      on: { click: () => choisir(index) },
    }, q.choix[index]),
  )

  function choisir(index: number): void {
    if (repondu || !s || !q || !etape) return
    repondu = true
    const juste = index === q.bonne
    const jour = aujourdhui()
    if (s.mode === 'revision' && !etape.repetition) sauver(noterReponse(prog, q.id, juste, jour))
    else sauver(marquerJour(prog, jour))
    seance = enregistrerReponse(s, juste)

    boutons.forEach((b, i) => {
      b.disabled = true
      if (ordre[i] === q.bonne) b.classList.add('juste')
      else if (ordre[i] === index) b.classList.add('faux')
    })
    setTimeout(() => correction(q, index, s.position + 1), 450)
  }

  afficher(
    ecran(
      'question',
      [
        h('p', { class: 'etiquette' }, etape.repetition ? 'Deuxième essai · ' + titreTheme(q.theme) : titreTheme(q.theme)),
        h('h2', { class: 'enonce' }, ...texteRiche(q.enonce)),
        q.code ? blocCode(q.code) : null,
        q.donnees ? blocDonnees(q.donnees) : null,
        h('div', { class: 'choix' }, ...boutons),
      ],
      [],
      barreProgression(s, s.position + 1),
    ),
  )
}

function correction(q: QuestionApp, choisi: number, numero: number): void {
  const s = seance!
  const juste = choisi === q.bonne
  const pourquoi = juste ? undefined : q.pourquoi_faux?.[String(choisi)]
  const derniere = estTerminee(s)
  const classeReponse = 'reponse-texte' + (estCode(q) ? ' mono' : '')

  afficher(
    ecran(
      'correction',
      [
        h('h1', { class: 'verdict ' + (juste ? 'juste' : 'faux') }, juste ? 'Juste' : 'Faux'),
        h('p', { class: 'rappel-enonce' }, ...texteRiche(q.enonce)),
        q.code ? blocCode(q.code, q.type === 'code-completer' ? q.choix[q.bonne] : undefined) : null,
        q.donnees ? blocDonnees(q.donnees) : null,
        h('section', { class: 'bloc juste' },
          h('p', { class: 'etiquette' }, 'Bonne réponse'),
          h('p', { class: classeReponse }, q.choix[q.bonne]),
        ),
        juste
          ? null
          : h('section', { class: 'bloc faux' },
              h('p', { class: 'etiquette' }, 'Ta réponse'),
              h('p', { class: classeReponse }, q.choix[choisi]),
              pourquoi ? h('p', { class: 'pourquoi' }, ...texteRiche(pourquoi)) : null,
            ),
        h('p', { class: 'explication' }, ...texteRiche(q.explication)),
      ],
      [bouton(derniere ? 'Voir le bilan' : 'Suivant', derniere ? bilanSeance : question)],
      barreProgression(s, numero),
    ),
  )
}

function bilanSeance(): void {
  const s = seance
  if (!s) return accueil()
  const b = bilan(s)
  const ratees = b.ratees.map((id) => PAR_ID.get(id)).filter((q): q is QuestionApp => q !== undefined)

  afficher(
    ecran(
      'bilan',
      [
        h('header', { class: 'score' },
          h('div', { class: 'grand-nombre' }, `${b.score} / ${b.total}`),
          h('p', { class: 'subtitle' },
            s.mode === 'entrainement' ? 'Entraînement : tes révisions ne changent pas.' : 'Bonnes réponses du premier coup'),
        ),
        h('h2', { class: 'titre-section' }, ratees.length ? 'Notions à revoir' : 'Aucune erreur'),
        ...ratees.map((q) =>
          h('section', { class: 'bloc' },
            h('p', { class: 'etiquette' }, titreTheme(q.theme)),
            h('p', {}, ...texteRiche(q.enonce)),
            q.code ? blocCode(q.code) : null,
            q.donnees ? blocDonnees(q.donnees) : null,
            h('p', { class: 'secondaire' }, 'Réponse : ', h('span', { class: estCode(q) ? 'mono' : '' }, q.choix[q.bonne])),
          ),
        ),
      ],
      [bouton(`Encore ${prog.reglages.parSeance}`, commencer), bouton('Terminer', accueil, 'secondary')],
    ),
  )
}

// ---------- Statistiques ----------

function stats(): void {
  const jour = aujourdhui()
  const dues = questionsDues(QUESTIONS, prog.cartes, jour).length
  const parTheme = statsParTheme(QUESTIONS, prog.cartes)
  const g = statsGlobales(QUESTIONS, prog.cartes)
  const enSerie = serie(prog.jours, jour)

  afficher(
    ecran(
      'stats',
      [
        h('h1', {}, 'Statistiques'),
        h('section', { class: 'carte chiffres' },
          h('div', {}, h('div', { class: 'grand-nombre' }, dues), h('div', { class: 'secondaire' }, 'à revoir aujourd’hui')),
          h('div', {}, h('div', { class: 'grand-nombre' }, `${g.vues}`), h('div', { class: 'secondaire' }, `vues sur ${g.total}`)),
          h('div', {}, h('div', { class: 'grand-nombre' }, g.reussite === null ? '–' : `${Math.round(g.reussite * 100)} %`), h('div', { class: 'secondaire' }, 'de bonnes réponses')),
          h('div', {}, h('div', { class: 'grand-nombre' }, `${enSerie}`), h('div', { class: 'secondaire' }, enSerie > 1 ? 'jours de suite' : 'jour de suite')),
        ),
        h('p', { class: 'secondaire' },
          'Chaque bonne réponse fait monter une question d’une boîte, et la barre avance. En boîte 5, elle est maîtrisée : révision dans 30 jours.'),
        ...parTheme.map((t) =>
          h('section', { class: 'theme' },
            h('div', { class: 'ligne' },
              h('span', {}, titreTheme(t.theme)),
              h('span', { class: 'pourcent' }, `${Math.round(t.progression * 100)} %`)),
            h('div', { class: 'barre' }, h('div', { class: 'rempli', style: { width: `${t.progression * 100}%` } })),
            h('p', { class: 'secondaire' }, `${t.vues} vues sur ${t.total} · ${t.maitrisees} maîtrisée${t.maitrisees > 1 ? 's' : ''}`),
          ),
        ),
      ],
      [bouton('Retour', accueil, 'secondary')],
    ),
  )
}

// ---------- Réglages : questions par séance, export, import ----------

function reglages(message?: string): void {
  const fichier = h('input', { type: 'file', accept: 'application/json,.json', class: 'cache', 'aria-hidden': 'true', tabindex: '-1' })
  fichier.addEventListener('change', () => {
    const f = fichier.files?.[0]
    if (f) void importer(f)
  })

  const segments = h('div', { class: 'segments', role: 'radiogroup', 'aria-label': 'Questions par séance' },
    ...CHOIX_SEANCE.map((n) =>
      h('button', {
        type: 'button',
        role: 'radio',
        'aria-checked': String(prog.reglages.parSeance === n),
        class: 'segment' + (prog.reglages.parSeance === n ? ' actif' : ''),
        on: { click: () => {
          sauver({ ...prog, reglages: { ...prog.reglages, parSeance: n } })
          reglages()
        } },
      }, String(n)),
    ),
  )

  afficher(
    ecran(
      'reglages',
      [
        h('h1', {}, 'Réglages'),
        h('section', { class: 'groupe' },
          h('h2', { class: 'titre-section' }, 'Questions par séance'),
          segments,
        ),
        h('section', { class: 'groupe' },
          h('h2', { class: 'titre-section' }, 'Sauvegarde'),
          h('p', { class: 'secondaire' },
            prog.dernierExport ? `Dernier export : ${dateLongue(prog.dernierExport)}` : 'Jamais exportée'),
          h('p', { class: 'secondaire' },
            'Ta progression reste sur ce téléphone. Exporte-la de temps en temps et range le fichier dans Fichiers.'),
          bouton('Exporter la progression', () => void exporter(), 'secondary'),
          bouton('Importer une sauvegarde', () => fichier.click(), 'secondary'),
          fichier,
          message ? h('p', { class: 'message', role: 'status' }, message) : null,
        ),
      ],
      [bouton('Retour', accueil, 'secondary')],
    ),
  )
}

async function exporter(): Promise<void> {
  const jour = aujourdhui()
  const nom = nomFichierExport(jour)
  const texte = texteExport(prog)
  const fichier = new File([texte], nom, { type: 'application/json' })

  // Sur téléphone, la feuille de partage permet « Enregistrer dans Fichiers ».
  const tactile = window.matchMedia('(pointer: coarse)').matches
  let fait = false
  if (tactile && navigator.canShare?.({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier] })
      fait = true
    } catch (e) {
      if ((e as Error).name === 'AbortError') return reglages('Export annulé.')
    }
  }
  if (!fait) {
    const url = URL.createObjectURL(fichier)
    const lien = h('a', { href: url, download: nom, class: 'cache' })
    document.body.append(lien)
    lien.click()
    lien.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
  sauver({ ...prog, dernierExport: jour })
  reglages(`Sauvegarde exportée : ${nom}`)
}

async function importer(f: File): Promise<void> {
  let lue: Progression
  try {
    if (f.size > 2_000_000) throw new Error('fichier trop gros pour être une sauvegarde')
    lue = lireFichierImporte(await f.text())
  } catch (e) {
    return reglages(`Import impossible : ${(e as Error).message}.`)
  }

  const connues = Object.keys(lue.cartes).filter((id) => PAR_ID.has(id)).length
  afficher(
    ecran(
      'reglages',
      [
        h('h1', {}, 'Importer'),
        h('section', { class: 'carte' },
          h('p', {}, f.name),
          h('p', { class: 'secondaire' },
            `${pluriel(connues, 'question vue', 'questions vues')}, ${pluriel(lue.jours.length, 'jour joué', 'jours joués')}` +
              (lue.jours.length ? `, dernier le ${dateLongue(lue.jours[lue.jours.length - 1])}` : '') + '.'),
        ),
        h('p', {}, 'Cette sauvegarde va remplacer ta progression actuelle sur ce téléphone.'),
      ],
      [
        bouton('Remplacer ma progression', () => {
          sauver(lue)
          reglages('Sauvegarde importée.')
        }),
        bouton('Annuler', () => reglages(), 'secondary'),
      ],
    ),
  )
}

// ---------- Démarrage ----------

// Le jeu de thèmes sert à l'écran Stats ; on vérifie qu'il y a bien du contenu.
if (THEMES.length === 0) {
  afficher(ecran('accueil', [h('p', {}, 'Aucune question chargée.')]))
} else {
  accueil()
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Pas de hors-ligne si l'enregistrement échoue ; l'app marche quand même.
    })
  })
}
