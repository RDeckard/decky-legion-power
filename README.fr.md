# Legion Power

[English](README.md) · [Permissions](SECURITY.md) · [Compilation et tests](docs/BUILD.md)

J’ai créé Legion Power pour le **Lenovo Legion Go S sous SteamOS**. Ce plugin Decky permet de masquer la fenêtre **Chargeur lent** qui interrompt parfois les jeux. Il compte les alertes masquées et te propose de réessayer sans filtre quand elles semblent avoir disparu.

**Compatibilité** · Plugin testé sur le Legion Go S (83N6) sous SteamOS. La compatibilité avec les autres modèles de Legion Go reste à vérifier.

**[Télécharger Legion Power 0.6.4](https://github.com/RDeckard/decky-legion-power/releases/tag/v0.6.4)** · Choisis Filter ou Full. Ce plugin indépendant a été développé avec l’aide de l’IA. Il n’a pas été validé par le catalogue Decky, Valve ou Lenovo.

> Masquer la fenêtre ne change pas la puissance reçue. Si la batterie se vide en jeu ou que tu as un doute sur l’alimentation, garde l’alerte visible et vérifie le chargeur, le câble et le dock.

<img src="docs/images/full-en.png" width="360" alt="Legion Power Full en anglais dans Decky avec le filtre Chargeur lent et la limite à 80 % activés">

**Langues** · Français, anglais, allemand, espagnol, italien, portugais (Portugal et Brésil), japonais, coréen et chinois (simplifié et traditionnel). Les deux ZIP incluent les 11 variantes.

## Choisir une édition

- **Filter** est recommandé si tu veux choisir entre fenêtre, bandeau et silence, suivre les alertes et être prévenu d’une décharge sur secteur. Le plugin fonctionne sans module Python ni droits root.
- **Full** ajoute la limite de charge à 80 %, les notifications de profil et les téléchargements écran éteint sur le **LENOVO 83N6**. Son module Python fonctionne avec les droits root pendant toute la durée de son chargement. Les commandes d’écran et de profil s’exécutent avec les droits de l’utilisateur.

Une version de Full 0.6.2 a été vérifiée sur le Legion Go S 83N6 sous SteamOS 3.9.8 avec Decky Loader 3.3.1. Le retour de l’écran et du profil initial a été confirmé. La veille automatique après une file Steam réelle reste à vérifier. La capture montre Full 0.6.4. La compatibilité avec le Steam Deck reste à tester. Une mise à jour de Steam peut modifier le fonctionnement de l’alerte ou du suivi de l’alimentation.

## Installer et tester

1. Installe [Decky Loader](https://github.com/SteamDeckHomebrew/decky-loader). [Construis le ZIP](docs/BUILD.md) ou [télécharge une des deux éditions](https://github.com/RDeckard/decky-legion-power/releases/tag/v0.6.4). Le ZIP du code source de GitHub ne convient pas.
2. Vérifie la somme SHA-256 et copie le ZIP choisi sur la console. Les deux éditions partagent le même nom. Désinstalle l’ancienne avant de changer d’édition.
3. Active le mode développeur de Decky. Dans **Paramètres → Développeur → Installer depuis un ZIP**, sélectionne l’archive et lis la demande de confirmation.
4. Ouvre **… → Decky → Legion Power**. Le panneau suit la langue de Steam et utilise l’anglais par défaut.

Le filtre est désactivé lors d’une première installation. Il reprend le choix existant lors d’une mise à jour. Il masque aussi l’ouverture manuelle du même dialogue depuis les détails de batterie. Les alertes de batterie faible restent indépendantes.

Lorsque le filtre est actif, ouvre **Suivi des alertes…**. Les trois barres indiquent les jours sans alerte, les branchements observés et les heures sur secteur. Le compteur des fenêtres masquées repart à zéro au changement de version de Steam ou de SteamOS. Chaque interception relance les trois critères. Après **14 jours, 15 branchements observés et 20 heures sur secteur** sans alerte, le plugin propose de tester sans filtre. Il ne le désactive jamais de lui-même. Les branchements très brefs peuvent échapper au suivi.

## Alertes et profils

- **Alerte « Chargeur lent »** propose **Fenêtre Steam**, **Bandeau discret** ou **Masquer l’alerte**. Le bandeau apparaît au maximum une fois par branchement. Le choix « Silencieux » de la 0.6.2 devient « Masquer l’alerte ». Aucun bandeau rétroactif au chargement du plugin.
- **Alerte de décharge** te prévient si la batterie perd au moins deux points en cinq minutes de baisse continue sur secteur. Tu reçois au maximum une alerte par branchement. Si tu désactives cette option, Legion Power ne te prévient plus en cas de décharge. Les alertes de batterie faible de Steam restent actives.
- **Bandeau de profil** dans Full affiche le nom du nouveau profil de performance pendant quatre secondes. Si tu désactives le bandeau, tu peux toujours lire le profil actuel sous l’interrupteur.

Quand l’alerte de décharge est active, le panneau indique les variations après cinq minutes de mesures continues sur secteur. « 5 dernières minutes : 79 % → 81 % » signifie que la batterie a gagné deux points. Une hausse ne déclenche aucune alerte. Si tu débranches la console ou que les mesures s’interrompent, le suivi reprend à zéro.

## Téléchargements écran éteint dans Full

Branche la console sur secteur, ferme le jeu, lance un téléchargement Steam local puis ouvre **Téléchargements Steam → Configurer…**. Choisis tes options avant de sélectionner **Éteindre l’écran**. La console reste éveillée pendant le transfert. Laisse les aérations libres et la console hors de son étui. A ou B dans la fenêtre de retour met fin à la session.

**Durée écran éteint** propose **Jusqu’à la fin** par défaut. Tu peux aussi choisir 30 minutes, 1 h, 2 h ou 4 h. À l’expiration du délai, l’écran se rallume même si le téléchargement continue.

**Après le dernier téléchargement** propose **Mettre en veille** par défaut. Quand Steam confirme la réussite de toute la file locale suivie, le plugin attend 60 secondes sans nouveau travail, rend le contrôle de l’écran et demande la veille à Steam. Choisis **Rallumer l’écran** pour rester éveillé. Une pause, une annulation, une perte de connexion, un débranchement, le lancement d’un jeu ou un résultat incertain arrêtent la session sans demander la veille. Les transferts programmés pour plus tard sont exclus. Tes réglages de veille habituels restent applicables.

L’option **Profil silencieux temporaire** est activée par défaut à chaque ouverture du menu. Une fois l’écran éteint, le plugin passe temporairement du mode Équilibré ou Performance au mode Silencieux de Lenovo. Il laisse les modes Silencieux et Personnalisé intacts. Le profil de départ est rétabli avant la veille ou à la fin de la session. Si tu changes de profil entre-temps, ton choix reste prioritaire. Désactive cette option avant de démarrer pour garder le profil en cours. Le firmware gère le ventilateur. Les essais sur le dock n’ont montré aucune économie d’énergie durable par rapport au profil Équilibré.

Sur les autres modèles, Full masque les commandes de profil et de téléchargement et désactive la limite de charge. Les deux alertes de Filter dépendent des données fournies par Steam. La compatibilité au-delà du Legion Go S reste à tester. Le Steam Deck propose déjà [les téléchargements écran éteint à faible consommation](https://www.steamdeck.com/en/news?p=39) et [la limite de charge](https://www.steamdeck.com/en/news?p=54).

## Retirer le plugin ou signaler un problème

Le mode de conservation Lenovo reste en place. Ajuste-le si besoin avant de retirer Full depuis les paramètres de Decky. Redémarre Steam si le panneau reste affiché. Les compteurs locaux peuvent subsister. Pour [signaler un problème](https://github.com/RDeckard/decky-legion-power/issues/new), précise l’édition, le modèle, les versions de SteamOS, Steam et Decky et les étapes pour reproduire le problème. Évite les numéros de série et les journaux privés.

## Des idées pour le Legion Go S ?

J’adore le Legion Go S et je serais ravi d’ajouter d’autres fonctionnalités au plugin. [Propose une amélioration sur GitHub](https://github.com/RDeckard/decky-legion-power/issues/new) en précisant quand elle te serait utile.

## Licence

Le code original de Legion Power est sous [licence MIT](LICENSE). Les deux éditions incluent Decky API sous [LGPL-2.1](licenses/LGPL-2.1.txt), les [mentions correspondantes](THIRD_PARTY.md) et les sources permettant de modifier la bibliothèque puis de reconstruire le plugin.
