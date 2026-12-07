# Tests de régression

Depuis la racine du projet, avec les dépendances installées :

```bash
npm run test:regression
```

Le script utilise le moteur Node d'Electron pour charger le module natif `better-sqlite3` du projet. Il exécute les véritables gestionnaires IPC de `main.js` et le véritable `preload.js`, en simulant les fenêtres et les dialogues.

Chaque scénario possède une base temporaire indépendante. Le dossier de données de l'application et les fichiers de licence réels ne sont pas utilisés. Les scénarios de licence utilisent aussi un dossier personnel simulé et une horloge contrôlée.

Les 65 scénarios couvrent les parcours courants et les sept corrections d'intégrité : migrations avec conservation des lignes, restauration après validation et migration sur copie, reprise après interruption, journal WAL, conversion unique, protections OTR, statuts et montants après annulation ou suppression de situations.

Le chemin du rapport JSON est affiché à la fin. Le code de sortie est `0` si tous les scénarios passent, `1` si une assertion échoue, `2` en cas d'erreur du banc de tests.

La règle actuelle de numérotation selon l'année de création est conservée et vérifiée explicitement. Le scénario de sauvegarde incomplète attend désormais son refus avant remplacement, ainsi que la conservation des données actives.

Les contrôles du build React dans jsdom et des générateurs PDF sont documentés et archivés dans `rapports-tests/2026-10-18-corrections/`. Ils ne remplacent pas une session graphique Electron ou une impression physique.

## Vérification de la mise en page des PDF

```bash
npm run verif:pdf
```

À lancer avant chaque nouvelle version. Le script remplit une base temporaire avec les données de test (plus des cas difficiles : fiches vierges, services de 22 actions, ancien format de fiche), génère tous les types de documents (proformas, factures, situations, avoirs, bordereaux, appels d'offres, lettres, enveloppes, attestations, rapports, les trois fiches d'intervention, détail OTR) et relève la position de chaque texte écrit. Il signale :

- **MARGE** : un texte qui dépasse la marge gauche ou droite ;
- **PIED DE PAGE** : un texte du contenu écrit sur le pied de page ;
- **CHEVAUCHEMENT** : deux textes qui se superposent (y compris un texte imprimé deux fois au même endroit).

Le dossier des PDF générés est affiché à la fin, pour le contrôle visuel de ce que le script ne mesure pas (centrage, équilibre des pages). Code de sortie `1` s'il reste un problème.

Règles de mise en page des tableaux : titres de colonnes centrés ; contenu centré verticalement dans sa case ; colonnes courtes (service, quantités, pièces, contrôle et cases à cocher) centrées horizontalement ; textes longs (désignations, actions) alignés à gauche.
