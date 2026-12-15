#!/usr/bin/env python3
"""Vérifie les fichiers questions/*.json.

1. Format et règles de qualité (4 choix, explication courte, code de 8 lignes
   et 38 caractères de large au maximum, identifiants uniques...).
2. Réponses des questions de code, par exécution réelle du code :
   - "code-sortie" : la bonne réponse doit être ce que le code affiche
     (ou le nom de l'erreur s'il plante, par exemple "TypeError"),
     et aucun autre choix ne doit donner le même résultat.
   - "code-completer" : avec la bonne réponse à la place de ___, le code doit
     afficher `attendu` ; avec chaque mauvais choix, le résultat doit différer.

Les questions marquées "verif": "manuel" ne sont pas exécutées (code qui
demande une bibliothèque lourde comme PyTorch) ; leur format est quand même
contrôlé.

Utilisation, depuis la racine du projet :
    python scripts/verifier_questions.py            # tout vérifier
    python scripts/verifier_questions.py --rapide   # format seulement

Code de sortie : 0 si tout est bon, 1 sinon.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
DOSSIER = RACINE / "questions"
TYPES = {"qcm", "code-sortie", "code-completer", "vrai-faux"}
TYPES_CODE = {"code-sortie", "code-completer"}
LARGEUR_CODE_MAX = 38
LIGNES_CODE_MAX = 8
EXPLICATION_MAX = 450
CHOIX_MAX = 50
DELAI_SECONDES = 30


def normaliser(texte):
    lignes = [ligne.rstrip() for ligne in texte.strip().splitlines()]
    return "\n".join(lignes)


def executer(code):
    """Exécute le code dans un processus séparé.

    Retourne ce qu'il affiche, ou le nom de l'exception s'il plante.
    """
    with tempfile.TemporaryDirectory() as dossier_temp:
        try:
            resultat = subprocess.run(
                [sys.executable, "-c", code],
                capture_output=True,
                encoding="utf-8",
                errors="replace",
                timeout=DELAI_SECONDES,
                cwd=dossier_temp,
                env={**os.environ, "PYTHONIOENCODING": "utf-8", "PYTHONUTF8": "1"},
            )
        except subprocess.TimeoutExpired:
            return "TIMEOUT"
    if resultat.returncode != 0:
        lignes = [ligne for ligne in resultat.stderr.strip().splitlines() if ligne.strip()]
        derniere = lignes[-1] if lignes else "ErreurInconnue"
        nom = derniere.split(":")[0].strip()
        return nom.split(".")[-1]
    return normaliser(resultat.stdout)


def verifier_format(question, theme, erreurs):
    qid = question.get("id", "?")

    def err(message):
        erreurs.append(f"{qid} : {message}")

    for cle in ("id", "type", "niveau", "enonce", "choix", "bonne", "explication"):
        if cle not in question:
            err(f"champ manquant « {cle} »")
            return
    if not re.fullmatch(r"[a-z]+-\d{3}", qid):
        err("identifiant au mauvais format (attendu : py-001)")
    t = question["type"]
    if t not in TYPES:
        err(f"type inconnu « {t} »")
        return
    if question["niveau"] not in (1, 2, 3):
        err("niveau doit valoir 1, 2 ou 3")
    if not question["enonce"].strip():
        err("énoncé vide")
    choix = question["choix"]
    if t == "vrai-faux":
        if choix != ["Vrai", "Faux"]:
            err('les choix d\'un vrai-faux doivent être ["Vrai", "Faux"]')
    else:
        if len(choix) != 4:
            err(f"{len(choix)} choix au lieu de 4")
        if len(set(choix)) != len(choix):
            err("choix en double")
        for c in choix:
            if len(c) > CHOIX_MAX:
                err(f"choix trop long ({len(c)} caractères) : {c[:30]}...")
    if not isinstance(question["bonne"], int) or not 0 <= question["bonne"] < len(choix):
        err("« bonne » n'est pas un index de choix valide")
    if len(question["explication"]) > EXPLICATION_MAX:
        err(f"explication trop longue ({len(question['explication'])} caractères)")
    if not question["explication"].strip():
        err("explication vide")
    pf = question.get("pourquoi_faux", {})
    for cle, texte in pf.items():
        if not cle.isdigit() or int(cle) >= len(choix) or int(cle) == question.get("bonne"):
            err(f"pourquoi_faux : clé « {cle} » invalide")
        if len(texte) > 220:
            err(f"pourquoi_faux[{cle}] trop long")
    if t in TYPES_CODE:
        code = question.get("code")
        if not code:
            err("code manquant")
            return
        lignes = code.split("\n")
        if len(lignes) > LIGNES_CODE_MAX:
            err(f"code de {len(lignes)} lignes (maximum {LIGNES_CODE_MAX})")
        for ligne in lignes:
            if len(ligne) > LARGEUR_CODE_MAX:
                err(f"ligne de code trop large ({len(ligne)}) : {ligne}")
            if "\t" in ligne:
                err("tabulation dans le code")
        if t == "code-completer":
            if code.count("___") != 1:
                err("le code doit contenir exactement un ___")
            if "attendu" not in question:
                err("champ « attendu » manquant")
    elif "code" in question:
        err("« code » n'est permis que pour les questions de code")
    if "donnees" in question:
        if t in TYPES_CODE:
            err("« donnees » n'est permis que pour les qcm et vrai-faux")
        donnees = question["donnees"]
        if not isinstance(donnees, str) or not donnees.strip():
            err("« donnees » doit être un texte non vide")
        else:
            lignes = donnees.split("\n")
            if len(lignes) > LIGNES_CODE_MAX:
                err(f"donnees de {len(lignes)} lignes (maximum {LIGNES_CODE_MAX})")
            for ligne in lignes:
                if len(ligne) > LARGEUR_CODE_MAX:
                    err(f"ligne de donnees trop large ({len(ligne)}) : {ligne}")
                if "\t" in ligne:
                    err("tabulation dans donnees")
    if question.get("verif", "auto") not in ("auto", "manuel"):
        err("« verif » doit valoir auto ou manuel")


def taches_execution(question):
    """Retourne la liste des (description, code, verification) à exécuter."""
    if question["type"] not in TYPES_CODE or question.get("verif") == "manuel":
        return []
    taches = []
    qid = question["id"]
    if question["type"] == "code-sortie":
        taches.append((qid, question["code"], ("sortie", question)))
    else:
        for i, morceau in enumerate(question["choix"]):
            code = question["code"].replace("___", morceau)
            taches.append((qid, code, ("completer", question, i)))
    return taches


def controler(tache, sortie):
    qid, _, info = tache
    question = info[1]
    if info[0] == "sortie":
        bonne = normaliser(question["choix"][question["bonne"]])
        if sortie != bonne:
            return f"{qid} : le code donne « {sortie} » mais la bonne réponse est « {bonne} »"
        doublons = [
            c for i, c in enumerate(question["choix"])
            if i != question["bonne"] and normaliser(c) == sortie
        ]
        if doublons:
            return f"{qid} : un mauvais choix donne aussi la bonne réponse : {doublons}"
        return None
    i = info[2]
    attendu = normaliser(question["attendu"])
    if i == question["bonne"] and sortie != attendu:
        return f"{qid} : avec la bonne réponse, le code donne « {sortie} » au lieu de « {attendu} »"
    if i != question["bonne"] and sortie == attendu:
        return f"{qid} : le choix « {question['choix'][i]} » donne aussi le résultat attendu"
    return None


def main():
    rapide = "--rapide" in sys.argv
    fichiers = sorted(DOSSIER.glob("*.json"))
    if not fichiers:
        print(f"Aucun fichier dans {DOSSIER}")
        return 1
    erreurs = []
    ids_vus = set()
    enonces_vus = set()
    toutes = []
    resume = []
    for fichier in fichiers:
        try:
            donnees = json.loads(fichier.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            erreurs.append(f"{fichier.name} : JSON invalide ({e})")
            continue
        for cle in ("theme", "titre", "questions"):
            if cle not in donnees:
                erreurs.append(f"{fichier.name} : champ manquant « {cle} »")
        questions = donnees.get("questions", [])
        compteur = Counter(q.get("type") for q in questions)
        positions = Counter(q.get("bonne") for q in questions if q.get("type") != "vrai-faux")
        resume.append((fichier.name, len(questions), dict(compteur), dict(sorted(positions.items()))))
        for q in questions:
            verifier_format(q, donnees.get("theme"), erreurs)
            if q.get("id") in ids_vus:
                erreurs.append(f"{q.get('id')} : identifiant en double")
            ids_vus.add(q.get("id"))
            e = q.get("enonce", "").strip().lower() + "|" + q.get("code", "") + "|" + q.get("donnees", "")
            if e in enonces_vus:
                erreurs.append(f"{q.get('id')} : énoncé en double")
            enonces_vus.add(e)
            toutes.append(q)

    nb_executions = 0
    if not rapide and not erreurs:
        taches = [t for q in toutes for t in taches_execution(q)]
        nb_executions = len(taches)
        with ThreadPoolExecutor(max_workers=4) as pool:
            sorties = list(pool.map(lambda t: executer(t[1]), taches))
        for tache, sortie in zip(taches, sorties):
            probleme = controler(tache, sortie)
            if probleme:
                erreurs.append(probleme)

    print("Fichier                  Questions  Types  (positions de la bonne réponse)")
    for nom, n, types, pos in resume:
        print(f"{nom:<24} {n:>9}  {types}  {pos}")
    print(f"\nTotal : {len(toutes)} questions")
    if rapide:
        print("Mode rapide : le code n'a pas été exécuté.")
    else:
        manuelles = sum(1 for q in toutes if q["type"] in TYPES_CODE and q.get("verif") == "manuel")
        print(f"Code exécuté : {nb_executions} exécutions ; {manuelles} question(s) de code vérifiées à la main.")
    if erreurs:
        print(f"\n{len(erreurs)} problème(s) :")
        for e in erreurs:
            print(" -", e)
        return 1
    print("\nTout est bon.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
