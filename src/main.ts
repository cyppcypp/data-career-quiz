import './style.css'

// Étape 2 : le bouton « Commencer » n'a pas encore d'effet.

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Pas de hors-ligne si l'enregistrement échoue ; l'app marche quand même.
    })
  })
}
