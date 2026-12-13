# Legion Power

[English](README.md) · [Permissions](SECURITY.md) · [Compilation et tests](docs/BUILD.md)

Legion Power permet de masquer la fenêtre **Chargeur lent** qui interrompt parfois les jeux sur le Lenovo Legion Go S. Il compte les ouvertures bloquées et indique quand il peut être utile de réessayer sans filtre.

**[Télécharger la préversion 0.4.0](https://github.com/RDeckard/decky-legion-power/releases/tag/v0.4.0)** · Choisis Filter ou Full. Ce plugin indépendant a été développé avec l’aide de l’IA. Il n’a pas été validé par le catalogue Decky, Valve ou Lenovo.

> Masquer la fenêtre ne change pas la puissance reçue. Si la batterie se vide en jeu ou que tu as un doute sur l’alimentation, garde l’alerte visible et vérifie le chargeur, le câble et le dock.

<img src="docs/images/full-fr.png" width="360" alt="Legion Power Full dans Decky avec le filtre Chargeur lent et la limite à 80 % activés">

**Langues de la 0.5.0** · Français, anglais, allemand, espagnol, italien, portugais (Portugal et Brésil), japonais, coréen et chinois (simplifié et traditionnel). [Compile la 0.5.0](docs/BUILD.md) pour profiter des 11 variantes. Les ZIP de la 0.4.0 proposent le français et l’anglais.

## Choisir une édition

- **Filter** est le choix recommandé pour masquer les interruptions. Le filtre et les compteurs fonctionnent sans module Python ni demande de droits root par le plugin.
- **Full** ajoute le bouton de conservation à 80 % sur le **LENOVO 83N6**. Son module Python fonctionne avec les droits root pendant toute la durée de son chargement. Il lit le mode existant et demande un changement uniquement lorsque tu actionnes le bouton.

Nous avons testé les deux ZIP publics de la 0.4.0 sur un Legion Go S 83N6 sous SteamOS 3.9.8 avec Decky 3.3.1. Nous avons déclenché l’alerte pour vérifier le filtre et contrôlé le réglage de conservation dans le système après chaque bascule. La capture montre Full 0.4.0. Les autres variantes et le Steam Deck ne sont pas validés.

## Installer et tester

1. Installe [Decky Loader](https://github.com/SteamDeckHomebrew/decky-loader). [Construis le ZIP](docs/BUILD.md) ou [télécharge une des deux éditions](https://github.com/RDeckard/decky-legion-power/releases/tag/v0.4.0). Le ZIP du code source de GitHub ne convient pas.
2. Vérifie la somme SHA-256 et copie le ZIP choisi sur la console. Les deux éditions partagent le même nom. Désinstalle l’ancienne avant de changer d’édition.
3. Active le mode développeur de Decky. Dans **Paramètres → Développeur → Installer depuis un ZIP**, sélectionne l’archive et lis la demande de confirmation.
4. Ouvre **… → Decky → Legion Power**. Le panneau suit la langue de Steam et utilise l’anglais par défaut.

Le filtre est désactivé lors d’une première installation. Il reprend le choix existant lors d’une mise à jour. Il masque aussi l’ouverture manuelle du même dialogue depuis les détails de batterie. Les alertes de batterie faible restent indépendantes.

Le compteur des fenêtres masquées repart à zéro au changement de version de Steam ou de SteamOS. Chaque interception relance les trois critères. Après **14 jours, 15 branchements observés et 20 heures sur secteur** sans alerte, le plugin propose de tester sans filtre. Il ne le désactive jamais de lui-même. Les branchements très brefs peuvent échapper au suivi.

## Retirer le plugin

Le mode de conservation Lenovo reste en place. Ajuste-le si besoin avant de retirer Full depuis les paramètres de Decky. Redémarre Steam si le panneau reste affiché. Les compteurs locaux peuvent subsister. Pour signaler un problème, précise l’édition, le modèle, les versions de SteamOS, Steam et Decky et les étapes pour reproduire le problème. Évite les numéros de série et les journaux privés.

## Licence

Le code original de Legion Power est sous [licence MIT](LICENSE). Les deux éditions incluent Decky API sous [LGPL-2.1](licenses/LGPL-2.1.txt), les [mentions correspondantes](THIRD_PARTY.md) et les sources permettant de modifier la bibliothèque puis de reconstruire le plugin.
