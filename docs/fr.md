# DK'Bus Dunkerque

Les prochains passages en temps réel des bus **DK'Bus** (réseau de la Communauté urbaine de Dunkerque) à vos arrêts, dans Gladys : minutes avant le prochain bus, ligne, destination, retard, suppressions.

L'intégration lit les **données ouvertes temps réel** de DK'Bus (flux SIRI publié sur le [point d'accès national transport.data.gouv.fr](https://transport.data.gouv.fr/datasets/offre-de-transports-reseau-dk-bus-de-la-communaute-urbaine-de-dunkerque-gtfs)). Pas de compte, pas de clé : il faut seulement que Gladys ait accès à Internet.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **DK'Bus Dunkerque** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** de l'intégration.

1. **Trouvez le code de vos arrêts.** Tapez un nom d'arrêt (ex. `Gare`) dans le bouton **Rechercher un arrêt** : l'intégration répond avec les codes correspondants et leurs lignes, par exemple `GARE2A: DUNKERQUE GARE [C1, C2, C3, C4]`. Un arrêt a **un code par sens** (`GARE2A` d'un côté de la rue, `GARE2R` de l'autre) : choisissez celui du sens que vous prenez.
2. **Arrêts à suivre** : listez les codes, séparés par des virgules, par exemple `GARE2A, 110R1A`. Ajoutez `:LIGNE` pour ne suivre qu'une ligne à cet arrêt : `GARE2A:C1`. Chaque entrée devient un appareil.
3. Réglez si besoin :
   - **Alerte « bus en approche »** : le déclencheur de scène se déclenche quand un bus arrive dans ce nombre de minutes (5 par défaut) ;
   - **Seuil de retard** : retard minimal, en minutes, du déclencheur « Départ en retard » (5 par défaut) ;
   - **Intervalle de rafraîchissement** : fréquence de lecture de chaque arrêt, en secondes (60 par défaut, une minute minimum).
4. Enregistrez, puis cliquez sur **Tester la connexion** : l'intégration vérifie le serveur temps réel et chaque arrêt suivi (`code inconnu` signale une faute de frappe).

## Utilisation

Ouvrez l'onglet **Découverte** : chaque arrêt suivi y apparaît, ajoutez-le. Ses fonctionnalités, mises à jour à chaque rafraîchissement :

| Fonctionnalité       | Contenu                                                  |
| -------------------- | -------------------------------------------------------- |
| Next departure       | minutes avant le prochain départ que vous pouvez prendre |
| Next line            | ligne de ce départ (`C1`, `15`…)                         |
| Next destination     | sa destination                                           |
| Next departure time  | son heure prévue (`07:03`), heure de Dunkerque           |
| Next departure delay | son retard en minutes (négatif s'il est en avance)       |
| Following departure  | minutes avant le départ d'après                          |

Les départs supprimés sont ignorés pour « prochain départ ». Quand plus aucun bus n'est annoncé (la nuit), les textes affichent `-` et les minutes gardent leur dernière valeur.

## Scènes et tableaux de bord

**Déclencheurs de scène** (filtrables par arrêt) :

- **Bus en approche** : un bus arrive à l'arrêt dans le nombre de minutes configuré. Variables : nom de l'arrêt, ligne, destination, minutes avant le départ, heure prévue, retard.
- **Départ en retard** : un départ a au moins le retard configuré. Variables : nom de l'arrêt, ligne, destination, retard, heure théorique, heure prévue, minutes avant le départ.
- **Départ supprimé** : un départ annoncé est supprimé. Variables : nom de l'arrêt, ligne, destination, heure théorique.

Chaque bus ne déclenche chaque événement qu'une fois.

**Action de scène** — **Obtenir le prochain départ** : lit un arrêt suivi en direct et renvoie le prochain départ encore attrapable. Champs : l'arrêt, une ligne (facultatif), le temps de trajet jusqu'à l'arrêt (les bus partant plus tôt sont ignorés). Résultats : `found` (départ trouvé), ligne, destination, minutes, heure prévue, retard. Exemple : « à 7 h 30 en semaine, si le prochain C1 a plus de 5 minutes de retard, m'envoyer un message ».

**Widget de tableau de bord** — **Prochains passages** : choisissez un arrêt suivi dans ses réglages. Il affiche les minutes avant le prochain bus (en direct), la liste des prochains départs avec leur retard ou leur suppression, et un bouton **Actualiser**.

## Aide

Une question, un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-dk-bus-dunkerque/issues).

Cette intégration n'est ni éditée ni soutenue par DK'Bus ou la Communauté urbaine de Dunkerque ; les horaires viennent de leurs données ouvertes, sans garantie.
