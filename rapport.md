# TP : Où sont les opportunités ?

Nom : Vatma El wavi — 22035 — Master DEML
Date : 7 décembre 2026
Dépôt GitHub : https://github.com/Fatma22035/TP_SIG_D3

## Captures

![Carte finale (Jenks, 5 classes)](captures/carte.png)
![Autre classification (quantiles, 5 classes)](captures/carte_methode2.png)
![Troisième classification (intervalles égaux)](captures/carte_methode3.png)
![Récit, ordinateur](captures/recit_ordinateur.png)
<img src="captures/recit_telephone.png" alt="Récit, téléphone (375 px)" style="max-width:300px">
![Récit, bascule en effectifs (cercles proportionnels)](captures/recit_effectifs.png)
![Récit, chômage en milieu rural (hachures et avertissement)](captures/recit_chomage_rural.png)

## Ce que je remarque dans les données

1. **Unités différentes** : `taux_chomage_14_64` est en % de 0 à 100 (26,43), mais `taux_analphabetisme_15_plus` et `part_universite_10_plus` sont des proportions de 0 à 1 (0,3069 ; 0,0264). Il faut multiplier par 100 avant d'afficher « % ».
2. **16 lignes pour 15 wilayas** : la première ligne, `Total`, est la valeur nationale, pas une wilaya. Elle sert de référence (on ne la recalcule pas comme moyenne des 15 taux).
3. **Cellules vides** : `population_rurale` et `taux_chomage_14_64_rural` sont vides pour les 3 wilayas de Nouakchott (100 % urbaines). C'est « pas de milieu rural », pas zéro.
4. **Noms différents selon les fichiers** : `Guidimakha` / `Guidimagha`, `Nouakchott-Nord` / `Nouakchott Nord` ; l'EDS a 14 régions (Tiris Zemmour et Inchiri fusionnés) ; le bac a 2 lignes par wilaya (2025 et 2026).
5. **Années différentes** : recensement 2023, EDS 2019-2021 (enquête, donc estimée), bac 2025-2026, OSM export 2026, population COD-PS 2022 (projection). Le seul fichier d'enquête est l'EDS.

## Thèse initiale

*« En 2023, le taux d'occupation des 14-64 ans est plus élevé dans les wilayas urbaines du nord-ouest (Nouakchott, Dakhlet Nouadhibou, Tiris Zemmour, Inchiri) que dans les wilayas rurales du sud-est (Hodh Chargui, Hodh El Gharbi, Assaba, Gorgol, Guidimagha). »*

- Colonne : `taux_occupation_14_64` (dataset.csv, RGPH 2023).
- Critère de réfutation : la thèse est fausse si au moins une wilaya du groupe nord-ouest a un taux d'occupation **inférieur** à celui d'une wilaya du groupe sud-est (sur la carte : une wilaya du nord-ouest plus claire qu'une du sud-est).
- Pourquoi l'écrire avant : pour ne pas ajuster ma question à la carte que je vois (biais de confirmation).

## Jointures (prédictions, diagnostic, validation)

**Prédiction (avant code)** : `adm1_name` contre `wilaya`. J'avais prévu 11 lignes en jointure interne et 15 en jointure à gauche, dont 4 vides. Le résultat est le même (11 / 15 dont 4 sans donnée) : je n'avais pas oublié la ligne `Total`, qui n'a pas de polygone et disparaît dans les deux cas.

**Diagnostic (console, `partie1.js`)** avec deux `Set` :
- clés du tableau sans polygone : `Total`, `Guidimakha`, `Nouakchott-Ouest`, `Nouakchott-Nord`, `Nouakchott-Sud` ;
- polygones sans ligne : `Guidimagha`, `Nouakchott Nord`, `Nouakchott Ouest`, `Nouakchott Sud`.

**Correction** : `starter/table_correspondance.csv`, 4 noms convertis : `Guidimakha → Guidimagha` (orthographe, kh / gh), et les 3 `Nouakchott-X → Nouakchott X` (ponctuation : tiret contre espace). La ligne `Total` est **retirée de la jointure** (ce n'est pas une wilaya) mais **gardée à part** comme valeur nationale de référence.

**Jointure à gauche** : `d3.index(donnees, d => d.nom_geo)` (qui lève une erreur s'il y a une clé en double), puis `geo.features.map(f => ({..., d: index.get(nom) ?? null}))`.

**Validation** : la console affiche *15 objets joints sur 15 polygones, 0 sans donnée, 0 doublon, jointure interne = jointure à gauche = 15*. S'il restait une wilaya sans donnée, un message rouge s'afficherait dans la page (`#erreur`) et dans la console (`console.error`). L'audit `python tools/audit_join.py --table-de-correspondance starter/table_correspondance.csv` confirme : « 4 noms convertis », jointure interne 15, à gauche 15 dont 0 sans donnée ; seule `Total` reste signalée.

**Jointure spatiale (tâche 1.3)** : après `rembobinerPourD3`, l'aire maximale d'une wilaya vaut 0,0064 sr (≪ 0,1). Sans rembobinage, elle vaut 188 sr (≥ 4π) et chaque point est « contenu » dans 14 wilayas (toutes sauf la sienne), ou dans les 15 s'il est hors du pays : un compte absurde.

| Wilaya | Établissements OSM | dont universités |
|---|---:|---:|
| Adrar | 24 | 0 |
| Assaba | 41 | 0 |
| Brakna | 32 | 0 |
| Dakhlet Nouadhibou | 12 | 0 |
| Gorgol | 20 | 0 |
| Guidimagha | 30 | 0 |
| Hodh Chargui | 21 | 1 |
| Hodh El Gharbi | 14 | 0 |
| Inchiri | 2 | 0 |
| Nouakchott Nord | 98 | 0 |
| Nouakchott Ouest | 115 | 14 |
| Nouakchott Sud | 141 | 4 |
| Tagant | 15 | 0 |
| Tiris Zemmour | 10 | 0 |
| Trarza | 14 | 1 |
| **Somme** | **589** | **20** |
| Hors de toute wilaya | 67 | |
| **Total** | **656** | |

La somme est conservée (589 + 67 = 656) et les comptes sont identiques à ceux de l'audit. Les points hors wilaya sont tous à moins de 3,2 km de la frontière (médiane 0,5 km) : 26 le long du fleuve Sénégal, 29 près de la frontière malienne (sud-est), 2 près de Nouadhibou (ex. `way/323370686`, [-17,089 ; 20,832]). Ce sont des écoles situées sur la frontière, que la simplification des limites (tolérance ≈ 1 km) laisse dehors, ou des écoles de l'autre côté (Sénégal, Mali) incluses dans l'export.

## Indicateur choisi

Mesures calculées dans le code (console, tâche 1.4) :

| Wilaya | Chômeurs (nombre) | Part des emplois du pays | Emplois pour 1 000 (14-64 ans) | Densité (hab./km²) | Chômage recalculé / fichier |
|---|---:|---:|---:|---:|---|
| Hodh Chargui | 28 659 | 12,08 % | 372,7 | 3,4 | 18,94 % / 18,94 % |
| Nouakchott Nord | 71 672 | 12,66 % | 334,1 | 2 809,9 | 35,78 % / 35,78 % |

Dénominateurs : aucun (nombre) ; emplois du pays (part) ; population de 14-64 ans (taux) ; surface en km² (densité). Écart maximal entre le chômage recalculé et le fichier sur les 15 wilayas : 0,005 point (arrondis).

**Choix : `taux_occupation_14_64`**. Il répond à « quelle chance une personne d'âge actif a-t-elle d'avoir un emploi ? ». Contrairement au nombre ou à la part, il ne dépend pas de la taille de la wilaya ; contrairement au taux de chômage, il ne baisse pas quand beaucoup de personnes ne cherchent pas d'emploi (voir Q11).

## Classification

Seuils pour `taux_occupation_14_64` (15 wilayas, 5 classes, console tâche 1.5) :

| Méthode | Seuils | Wilayas par classe (clair → foncé) |
|---|---|---|
| Jenks (ruptures naturelles) | 32,10 · 36,88 · 43,86 · 56,86 | 1 / 6 / 4 / 3 / 1 |
| Quantiles | 33,25 · 34,49 · 37,22 · 43,93 | 3 / 3 / 3 / 3 / 3 |
| Intervalles égaux | 34,22 · 39,88 · 45,54 · 51,20 | 6 / 5 / 2 / 1 / 1 |

**Choix : Jenks, 5 classes.** Les valeurs ont des « trous » nets (34,7 → 36,9 ; 37,7 → 43,9 ; 47,5 → 56,9) : Jenks place les bornes dans ces trous, donc deux wilayas de même couleur ont vraiment des valeurs proches. Avec les quantiles, **Hodh Chargui (37,3 %) et Assaba (37,7 %)** passent dans l'avant-dernière classe avec Dakhlet Nouadhibou (43,9 %), alors que 6 points les séparent ; et **Nouakchott Sud (34,7 %)** est rangée avec Hodh El Gharbi (36,9 %). Le lecteur croirait que le sud-est ressemble au nord-ouest. Avec les intervalles égaux, 11 wilayas sur 15 sont dans les deux classes claires et Inchiri seule écrase l'échelle. Défaut assumé de Jenks : deux classes d'une seule wilaya (Adrar, Inchiri) ; je les annonce dans la légende (nombre de wilayas par classe). Une valeur égale à un seuil (ex. 56,86) tombe dans la classe supérieure, ce que dit la légende « x à moins de y ».

## Choix de mise en page

- Titre-message (reste vrai avec les trois classifications, car il porte sur l'ordre des valeurs) ; sous-titre avec définition, population (14-64 ans), unité (%), année (RGPH 2023) et moyenne nationale (36,2 %, ligne `Total`).
- Projection Equal Earth (aires égales, `fitExtent`) ; palette `d3.schemeBlues[5]` (une teinte, lisible en niveaux de gris, clair = faible).
- Carton agrandi pour Nouakchott (3 wilayas de moins de 650 km², invisibles sinon), avec trait de rappel.
- Étiquettes directes (nom + valeur) : le message se lit sans survol.
- Légende : bornes, unité, méthode, nombre de wilayas par classe, entrée hachurée « donnée absente ».
- **Pas d'échelle ni de flèche du nord** : carte d'un seul pays, nord en haut ; l'échelle d'Equal Earth varie selon la latitude, une barre unique serait fausse sur une partie de la carte.
- Source, fichier, colonne, année, auteur et date sous la carte.

## Interprétation (Observation, Comparaison, Interprétation, Hypothèse, Preuve, Limite)

- **Observation** : en 2023, le taux d'occupation des 14-64 ans va de 28,6 % (Adrar) à 56,9 % (Inchiri) ; il dépasse 43 % dans quatre wilayas : Inchiri, Tiris Zemmour (47,5 %), Nouakchott Ouest (44,2 %) et Dakhlet Nouadhibou (43,9 %).
- **Comparaison** : Nouakchott Nord (33,4 %) et Sud (34,7 %) sont sous la moyenne nationale (36,2 %), et sous Hodh Chargui (37,3 %), Assaba (37,7 %) et Guidimagha (37,2 %).
- **Interprétation** : cela suggère que les meilleures chances d'avoir un emploi se trouvent dans les wilayas minières et portuaires peu peuplées, et pas dans la capitale en général.
- **Hypothèse** : une explication possible serait la présence d'emplois miniers et de pêche (Inchiri, Tiris Zemmour, Nouadhibou) ; il faudrait l'emploi par secteur et par wilaya pour la tester.
- **Preuve** : `dataset.csv`, colonne `taux_occupation_14_64`, RGPH 2023 ; valeur nationale = ligne `Total`.
- **Limite** : réponses déclarées ; Inchiri (20 603 personnes de 14-64 ans) et Tiris Zemmour (52 887) sont de petites populations ; une valeur par wilaya cache les écarts internes (MAUP) ; rien sur la qualité des emplois.

## Interactions justifiées

Récit en six étapes (`partie2.html`) :
1. **Question** : où une personne de 14-64 ans a-t-elle le plus de chances d'avoir un emploi ?
2. **Contexte** : 49,2 % d'actifs, 36,2 % en emploi, 26,4 % de chômage déclaré ; définition des trois taux.
3. **Première observation** : carte + classement du taux d'occupation (le nord-ouest minier en tête).
4. **Exploration** : survol, comparaison de deux wilayas, bascule effectifs, chômage par milieu.
5. **Contre-exemple** : nuage part urbaine × taux d'occupation (taille = 14-64 ans).
6. **Conclusion** prudente, avec limites et sources.

Disposition : sur ordinateur, carte à gauche et barres à droite (grille CSS 2 colonnes), nuage en pleine largeur dessous ; sur téléphone (< 820 px), tout l'un sous l'autre.

| Interaction | Question du lecteur | Ce qu'elle révèle | Ce qu'elle peut cacher ou fausser |
|---|---|---|---|
| Survol / focus clavier (infobulle + surlignage dans les 3 vues) | « Quelle est la valeur de cette wilaya, sur combien de personnes ? » | Valeur, valeur nationale, population concernée ; la même wilaya sur la carte, la barre et le nuage | Rien n'est visible sans survol : c'est pourquoi les barres ont des étiquettes directes |
| Clic (ou Entrée, ou tap) : comparer deux wilayas | « Ma wilaya fait-elle mieux que celle-là ? » | Taux et effectifs côte à côte + Mauritanie | Ne compare que deux wilayas à la fois ; le lecteur choisit ses exemples |
| Bascule taux / effectifs (cercles `scaleSqrt`, barres en transition) | « Où sont les gens, et pas seulement les taux ? » | Nouakchott Nord + Sud = 266 303 emplois, Inchiri 11 715 | Les grands nombres attirent l'œil vers les wilayas peuplées ; le titre change pour le dire |
| Filtre milieu (chômage urbain / rural) | « La moyenne cache-t-elle un écart ville / campagne ? » | Chômage urbain plus élevé presque partout ; Nouakchott hachurée (pas de rural) | Taux ruraux sur moins de 20 000 habitants (avertissement affiché) |
| Axe du nuage (urbain / université) | « Les wilayas urbaines ou diplômées ont-elles plus d'emplois ? » | Pas de relation simple | Erreur écologique : 15 moyennes, pas des individus |

Interaction sans effet sur la conclusion (« théâtre ») : la transition de couleur des aplats ; je la garde courte (0,5 s). La transition utile est celle des barres, qui suit chaque wilaya quand l'ordre change.

## Ma thèse mise à l'épreuve

- **Ce que je pensais** : le taux d'occupation (`taux_occupation_14_64`, 2023) est plus élevé dans le nord-ouest urbain, Nouakchott comprise, que dans le sud-est rural.
- **La vue qui l'a testée** : le nuage « part de la population urbaine × taux d'occupation » (et le classement). Elle aurait pu confirmer la thèse si les points montaient vers la droite.
- **Observation** : à droite (100 % urbain), Nouakchott Nord (33,4 %) et Sud (34,7 %) sont sous Hodh Chargui (37,3 %, 24 % urbain). Mon critère de réfutation est rempli. Le nord-ouest minier et portuaire (Inchiri 56,9 %, Tiris Zemmour 47,5 %, Dakhlet Nouadhibou 43,9 %) et Nouakchott Ouest (44,2 %) restent en tête.
- **Conclusion** : thèse **nuancée** : vraie pour le nord-ouest minier et portuaire, fausse pour « urbain » en général.
- **Interprétation** : la ville n'est pas synonyme d'emploi ; Nouakchott Nord et Sud regroupent 149 090 chômeurs déclarés, 40,8 % du total national.
- **Hypothèse** (non prouvée) : l'agriculture et l'élevage comptent comme emploi en milieu rural, alors qu'en ville on cherche un emploi salarié et on se déclare chômeur ; il faudrait une enquête emploi par type d'emploi et par milieu.
- **Ce qui me ferait changer d'avis une deuxième fois** : des données sur le sous-emploi ou le revenu par wilaya. Un emploi rural mal payé et saisonnier n'est pas la même « opportunité ».

## Réponses Q1 à Q20

**Q1.** Avec une jointure interne sans correction, Guidimagha et les 3 wilayas de Nouakchott disparaissent (11 lignes au lieu de 15) : sur la carte, ce sont des trous ou des formes sans couleur ; dans une moyenne nationale, on oublie 1,81 million d'habitants sur 4,93 (Nouakchott + Guidimakha), soit 37 % de la population. C'est plus dangereux qu'une erreur car rien ne prévient : le chiffre faux a l'air juste. *(dataset.csv, colonne `population`.)*

**Q2.** `bac_2025_2026_wilaya.csv` a 30 lignes (2 par wilaya) : la jointure donne 30 lignes, cardinalité n:1. Sur une carte, chaque polygone est dessiné deux fois (la dernière couleur gagne, au hasard de l'ordre) ; une somme compte deux fois chaque wilaya (ex. Nouakchott Sud : 12 008 + 13 890 = 25 898 « inscrits », qui mélange deux sessions). Clé unique : filtrer une année (`annee === 2026`) avant la jointure, ou utiliser la clé composée `wilaya|annee`.

**Q3.** L'EDS fusionne **Tiris Zemmour et Inchiri** en une seule région (« Tiris Zemour et Inchiri », 787 femmes interrogées), et écrit autrement `Hodh Echargui` et `Hodh Gharbi`. Copier la même valeur dans deux wilayas invente une précision qui n'existe pas. Deux solutions honnêtes : (1) dessiner la région fusionnée comme une seule forme (union des deux polygones) avec une légende qui le dit, coût : la carte ne suit plus les 15 wilayas ; (2) hachurer les deux wilayas avec la mention « région d'enquête fusionnée, valeur commune » et afficher la valeur une fois, coût : moins lisible, et deux wilayas sans valeur propre.

**Q4.** Chômage : RGPH 2023 (déc. 2023 – janv. 2024) ; internet : EDS 2019-2021 ; bac : sessions 2025 et 2026. Le sous-titre doit nommer chaque source avec son année et sa nature (recensement / enquête / résultats d'examen), et dire que les années diffèrent. Une population 2022 (projection, 13 unités dont un seul « Nouakchott ») ne peut pas servir de dénominateur à des admis de 2025 : années, découpage et nature différents ; et les admis se rapportent aux inscrits, pas à la population.

**Q5.** `taux_chomage_14_64` est en % (0 à 100 : 26,43 national) ; `taux_analphabetisme_15_plus` est une proportion (0 à 1 : 0,3069). Sur un même axe, l'analphabétisme apparaît collé à zéro (100 fois trop petit). Écrire « % » dans les deux légendes ferait lire « 0,31 % d'analphabètes » au lieu de 30,7 %. Il faut convertir (× 100) et le dire.

**Q6.** Non, ce ne sont pas des zéros. Une université absente d'OSM peut exister sans avoir été cartographiée ; le chômage rural de Nouakchott est vide parce qu'il n'y a pas de milieu rural (`population_rurale` vide). Sur la carte : hachures (pas de gris clair qui ressemblerait à une faible valeur), entrée « donnée absente » dans la légende, et dans le texte « absente, pas zéro ». Dans le code : `v == null` est testé avant tout calcul ou toute couleur (`fill` dans partie2.js).

**Q7.** Non. La wilaya qui a le plus de personnes en emploi est Nouakchott Sud (`occupes_14_64` = 137 683) mais son `taux_occupation_14_64` est de 34,7 %, sous la moyenne ; Inchiri n'a que 11 715 personnes en emploi mais le taux le plus haut (56,9 %).

**Q8.** Une carte en aplats du nombre de chômeurs fonce Nouakchott Nord (71 672) et Sud (77 419) mais aussi Hodh Chargui (28 659) parce qu'il est très peuplé (625 644 habitants) ; une grande surface foncée attire l'œil et fait croire à un « problème » qui n'est que de la taille. Un nombre se représente par des cercles proportionnels (aire ∝ effectif, `d3.scaleSqrt`) : c'est la bascule « effectifs » de la partie 2.

**Q9.** Quantiles, 15 wilayas, 5 classes : 3 wilayas dans la classe la plus foncée, quelles que soient les valeurs. Des valeurs très proches peuvent être séparées (Guidimagha 37,19 % et Hodh Chargui 37,27 %, à 0,08 point, sont dans deux classes différentes, de part et d'autre du seuil 37,22) et une valeur extrême (Inchiri 56,9 %) partage sa couleur avec 44,2 %. Avec les intervalles égaux, Inchiri étire l'échelle : 11 wilayas sur 15 tombent dans les deux classes claires, et deux classes n'ont qu'une wilaya.

**Q10.** Sur `taux_chomage_14_64` : intervalles égaux (seuils 22,1 · 26,0 · 29,9 · 33,9) → seules Adrar, Nouakchott Nord et Sud sont dans la classe foncée, la classe 4 est vide : « quelques wilayas en difficulté ». Quantiles → 6 wilayas sur 15 dans les deux classes foncées (Adrar, Nouakchott Nord et Sud, Dakhlet Nouadhibou, Tagant, Tiris Zemmour), tout le sud et l'est en clair : « un pays coupé en deux, nord contre sud ». Aucune n'est fausse en soi (les valeurs sont justes) ; ce qui est faux, c'est de présenter la classification sans dire ses seuils. La légende doit donner les bornes, la méthode et le nombre de wilayas par classe.

**Q11.** Wilayas au chômage le plus bas : Hodh Chargui 18,94 % (écart à la valeur nationale 26,43 % : −7,5 points) mais taux d'occupation 37,27 % contre 36,22 % (+1,1 point seulement) ; Guidimagha : −7,1 points de chômage, +1,0 point d'occupation. Le chômage y est bas surtout parce que l'activité est basse (45,98 % et 46,13 % contre 49,24 %) : beaucoup de personnes ne cherchent pas d'emploi. Inchiri fait exception : −8,3 points de chômage et **+20,6** points d'occupation, car son taux d'activité est très élevé (69,44 %). Donc un chômage faible ne signifie pas un marché du travail solide.

**Q12.** Trarza : chômage urbain 28,27 %, rural 20,49 %, ensemble 23,09 %. La valeur unique cache un écart de 7,8 points entre ville et campagne. Pour le pays : urbain 31,04 %, rural 19,48 %, ensemble 26,43 % : un seul chiffre national cache un écart de 11,6 points. Cas extrême : Tiris Zemmour, 35,23 % urbain contre 2,02 % rural.

**Q13.** Parce qu'un même taux ne concerne pas le même nombre de personnes : Inchiri a 18,12 % de chômage (2 593 chômeurs sur 14 308 actifs) et Hodh Chargui 18,94 % (28 659 chômeurs sur 151 335 actifs) : 11 fois plus de personnes concernées pour un taux presque égal. L'infobulle donne donc « calculé sur N actifs / personnes ».

**Q14.** La page s'ouvre sur les **taux**, le **taux d'occupation**, en bleu, triés par ordre décroissant : un lecteur qui ne touche à rien retient « le nord-ouest minier en tête ». Si elle s'ouvrait sur les **effectifs de chômeurs**, en orange, triée décroissante, il retiendrait « Nouakchott, problème national ». Une palette rouge sur le chômage dramatise, un tri alphabétique masque le classement. Je le dis dans le chapeau (« la page s'ouvre sur le taux d'occupation ») et dans l'encadré de définitions.

**Q15.** En milieu rural, le chômage le plus bas est à Tiris Zemmour : 2,02 %, calculé sur une population rurale de 10 720 habitants (tous âges ; le nombre d'actifs ruraux n'est pas dans le fichier). Inchiri suit (3,62 %, 10 527 habitants ruraux). Je ne le mettrais pas en titre : population trop petite (la page affiche un avertissement sous 20 000 habitants). Même question pour l'EDS : les estimations reposent sur quelques centaines de personnes interrogées, par exemple 643 femmes à Dakhlet Nouadhibou ou 728 à Nouakchott Ouest (internet chez les femmes : 71,6 %, la valeur la plus haute) ; sans intervalle de confiance, ces chiffres ne méritent pas non plus un titre.

**Q16.** Non, pas clairement. Nouakchott Ouest a la plus forte part de niveau université (13,8 %) et un chômage de 21,7 % (sous la moyenne), mais Nouakchott Nord (5,8 %) et Sud (4,5 %) ont le chômage le plus haut (35,8 % et 36,0 %), et Hodh Chargui (0,4 %) l'un des plus bas (18,9 %). Corrélation de rang (Spearman) ≈ +0,43, Pearson ≈ +0,12 sur 15 points : faible et fragile. Même avec une association, on ne peut pas dire que former plus ferait varier le chômage (erreur écologique, facteurs de confusion). Il faudrait des données individuelles (diplôme et situation d'emploi de chaque personne, enquête emploi) et idéalement un suivi dans le temps.

**Q17.** Densités (population ÷ `area_sqkm`) : Nouakchott Nord 2 810 hab./km², Sud 1 836, Ouest 328 ; Adrar et Tiris Zemmour 0,3. La ville (densité, urbanisation) peut expliquer **à la fois** plus d'études (universités et lycées sur place : 18 des 20 universités OSM sont à Nouakchott) et plus de chômage déclaré (emploi salarié rare, recherche d'emploi active, alors qu'à la campagne l'agriculture ou l'élevage familial comptent comme emploi). La densité est un facteur de confusion possible.

**Q18.** Sur les 13 régions comparables (sans la région fusionnée), la corrélation entre l'usage d'internet des femmes (EDS) et le taux d'occupation (RGPH) est d'environ +0,38 : faible. Mais les problèmes s'accumulent : (1) années différentes (2019-2021 contre 2023) ; (2) régions fusionnées (Tiris Zemmour + Inchiri) ; (3) enquête estimée contre recensement ; (4) femmes de 15-49 ans contre toute la population de 14-64 ans. Je ne conclurais rien.

**Q19.** Exemple : un filtre « wilayas de plus de 100 000 habitants de 14-64 ans » qui retire Inchiri, Tiris Zemmour et Adrar, ou un bouton qui masque Nouakchott Nord et Sud : la thèse « urbain = emploi » paraîtrait confirmée. Une interaction qui permet vraiment un contre-exemple montre **tous** les cas, sur une vue dont le résultat aurait pu être inverse (ici le nuage avec les 15 wilayas et la valeur nationale), et ne choisit pas les cas à la place du lecteur.

**Q20.** Une carte construite avec `dataset.csv` ne peut citer que **26,4 %** (RGPH 2023, 14-64 ans, chômage déclaré au recensement). Le sous-titre doit dire : « chômage déclaré au recensement RGPH 2023, 14-64 ans, ne suit pas exactement la définition du BIT ». On ne peut pas comparer la carte aux 14,04 % (enquête ANSADE T3 2026, BIT), 12,1 % (ILOSTAT 2025, 15 ans +) ou 10,3 % (Banque mondiale, estimation modélisée) : âges, méthodes et dates différents.

## Recommandation (250 à 350 mots)

**Note à l'organisme public de l'emploi et de la formation — inégalités géographiques à traiter en priorité**

Le recensement de 2023 (RGPH, `dataset.csv`) montre deux inégalités à ne pas confondre.

**1. Le volume : Nouakchott Nord et Sud.** Le taux d'occupation des 14-64 ans y est de 33,4 % et 34,7 % (colonne `taux_occupation_14_64`), sous la moyenne nationale de 36,2 %, et le chômage déclaré y atteint 35,8 % et 36,0 % (carte de la partie 1, classement de la partie 2). Surtout, ces deux wilayas regroupent 149 090 chômeurs déclarés, soit 40,8 % du total national (bascule « effectifs »). Un taux moyen sur beaucoup de personnes : une action y touche le plus de monde.

**2. Les taux : Adrar et le sud-est.** Adrar a le taux d'occupation le plus bas (28,6 %) et un chômage de 37,8 %, mais sur 41 580 personnes de 14-64 ans seulement. Au sud-est (Hodhs, Guidimagha), le chômage est bas (19 %) parce que beaucoup de personnes sont inactives (taux d'activité de 46 %) : le nuage de points et la comparaison de wilayas montrent qu'un chômage faible n'y signifie pas des emplois nombreux.

**Recommandation prudente.** Prioriser Nouakchott Nord et Sud pour le nombre de personnes concernées, et lancer pour Adrar et le sud-est une étude ciblée avant d'agir : ce sont des taux défavorables sur des populations plus petites, ou une inactivité dont on ignore les causes.

**Limites.** Ces chiffres sont déclarés au recensement : le chômage du RGPH (26,4 %) n'est pas comparable aux taux de l'enquête emploi suivant le BIT (14,04 % au 3e trimestre 2026). Une valeur par wilaya cache les écarts internes (urbain contre rural : 31,0 % contre 19,5 % au niveau national). Enfin, rien ne mesure ici la qualité des emplois : si le sous-emploi rural était élevé, la priorité pourrait basculer vers le sud-est.

**À vérifier avant d'agir** : l'enquête emploi trimestrielle de l'ANSADE par wilaya et par milieu, le type d'emploi (salarié, agricole, informel) et le revenu. Aucune relation causale (former plus pour réduire le chômage) n'est établie ici.

## Journal IA

Règle suivie : aucune IA dans les phases « Sans IA » ; dans les phases
« IA : indices seulement », uniquement des explications, des noms de fonctions
ou la cause d'une erreur, jamais de code complet ni de texte à copier.
Aucun chiffre de ce rapport ne vient d'une IA : tous sont calculés à partir
des fichiers du dossier data/.

### Usages par tâche

| Tâche | Étiquette | Outil | Demande (résumée) | Ce que j'ai gardé | Comment je l'ai vérifié | Modifié ou rejeté, et pourquoi |
|---|---|---|---|---|---|---|
| Lecture de l'énoncé | — | Claude | Convertir l'énoncé PDF en Word ; expliquer l'idée du TP et la liste des rendus | Le fichier Word de l'énoncé, la liste des rendus | Comparaison avec l'énoncé PDF (section 10) | Gardé |
| 0, 1.1, 1.4, 1.7, 2.1 | Sans IA | — | Aucun usage | — | — | — |
| 1.2, 1.3, 1.5, 2.2, 2.3 | IA : indices seulement | Claude | Explications et noms de fonctions, sans code complet ni texte à copier | Les explications ; le code est écrit par moi | Console, `tools/audit_join.py` (15 wilayas jointes, 589 + 67 = 656 points), seuils affichés dans la console | Détail des questions non consigné pendant la séance |
| 1.6, 2.4 | IA autorisée | Claude | Aide à la mise en page et au code de la bascule / du filtre | Parties de code vérifiées et expliquées (voir « Fonctions clés ») | Page rechargée sans erreur rouge ; chiffres comparés à `dataset.csv` | Détail des questions non consigné pendant la séance |
| 2.5 (rédaction) | Sans IA | — | Aucun usage pour « Ma thèse mise à l'épreuve » | — | — | — |
| 2.5 (code du nuage), bonus C | IA autorisée | Claude | Rendre lisibles les étiquettes du nuage de points | Marge droite de 110, libellés « Mauritanie » déplacés, objet `decalY` qui écarte quatre étiquettes | Page rechargée (Ctrl + Maj + R, cache désactivé), aucune erreur en console, noms « NKC » complets et étiquettes séparées à l'écran | Une seconde proposition rejetée (voir ci-dessous) |
| Finale | Relire, pas inventer | Claude | Vérifier si le dossier est complet ; produire le rapport en Word | La liste des points manquants (journal IA, en-tête) ; le rapport Word, au contenu identique à `rapport.md` | Audit relancé : 15 wilayas jointes, 0 sans donnée ; plusieurs chiffres recalculés identiques (Q1, Q11, Q13, Q16) | Aucun chiffre ni texte d'analyse ajouté par l'IA |

### Suggestion modifiée ou rejetée

- **Tâche :** 2.5 (nuage de points), bonus C.
- **Ce que l'IA proposait :** déplacer les annotations d'Inchiri (à droite du point) et de Nouakchott Nord (plus haut) pour qu'elles ne touchent plus les traits pointillés.
- **Pourquoi je l'ai rejetée :** inutile pour le message : les deux annotations sont déjà lisibles et ne changent aucune conclusion ; la modification n'était pas vérifiée sur les autres vues du nuage (axe université, taux de chômage), alors que la version actuelle l'est.
- **Comment je l'ai su :** en regardant le nuage dans le navigateur, avec les deux axes et les deux indicateurs.

### Fonctions clés expliquées

- **Jointure** (`d3.index` + `map`) : `d3.index` construit un dictionnaire nom → ligne et refuse les doublons ; on parcourt ensuite les 15 polygones (à gauche) et on attache la ligne trouvée, ou `null`.
- **Jointure spatiale** (`d3.geoContains`) : pour chaque point, on cherche le polygone qui le contient ; s'il n'y en a aucun, le point est compté à part.
- **Classification** (`scaleThreshold`, `scaleQuantile`, `scaleQuantize`) : chacune transforme une valeur en couleur selon des seuils (Jenks), des effectifs égaux (quantiles) ou des largeurs égales.
- **Projection** (`geoEqualEarth().fitExtent`) : projette les coordonnées en conservant les aires, et cadre la carte dans le rectangle donné.
- **Événements** : survol, focus, clic et Entrée modifient l'objet `etat` ; `majSurlignage` et `miseAJour` le lisent et redessinent toutes les vues.
- **Étiquettes du nuage** (`decalY`, produit avec l'IA) : un objet nom → décalage vertical en pixels ; il est ajouté à la position `y` de l'étiquette, pour séparer quatre noms dont les points sont presque au même endroit.

## Bonus (si faits)

- **Bonus A, palier 1** : bascule « effectifs » : cercles proportionnels (`d3.scaleSqrt`, rayon max 30 px) avec légende de taille (10 000 / 50 000 / 120 000 personnes en emploi).
- **Bonus C, palier 1** : deux annotations chiffrées sur le nuage (Nouakchott Nord : 100 % urbain mais 33,4 % en emploi ; Inchiri : 56,9 % sur 20 603 personnes).
- **Bonus D, palier 1** : 67 points hors wilaya, tous à moins de 3,2 km d'une frontière (médiane 0,5 km) : 26 le long du fleuve Sénégal, 29 près du Mali, 2 vers Nouadhibou. Explication : limites simplifiées (≈ 1 km) et écoles frontalières ou situées au Sénégal / au Mali dans l'export.
- **Bonus D, palier 2** : `population_2022_codps.csv` a 13 unités (un seul « Nouakchott »). **Par P-code**, la jointure « réussit » 13 fois mais elle est fausse : les P-codes de COD-PS ne sont pas ceux de COD-AB v03 (MR01 = Adrar dans COD-PS, Hodh Chargui dans la carte ; MR07 = Hodh El Chargi dans COD-PS, Adrar dans la carte). **Par nom**, 8 correspondances exactes (Adrar, Assaba, Brakna, Gorgol, Hodh El Gharbi, Inchiri, Tagant, Trarza) ; 5 noms écrits autrement (Dakhlet-Nouadhibou, Guidimakha, Hodh El Chargi, Tris-Zemmour, Nouakchott) et 3 polygones de Nouakchott sans partenaire. Population : Nouakchott 1 324 662 (projection 2022) contre 1 446 761 (somme des 3 wilayas, RGPH 2023). **Règle** : ne jamais joindre par un code sans vérifier qu'il vient de la même version du référentiel ; contrôler quelques lignes par le nom.
