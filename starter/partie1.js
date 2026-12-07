// Partie 1 : Ma carte des opportunités.
// Question : « Où sont les opportunités ? » — indicateur retenu : taux_occupation_14_64 (RGPH 2023).
// Ouvrir avec un serveur local : http://localhost:8000/starter/partie1.html (console ouverte, F12).

// ---------------------------------------------------------------------------
// 0. Chargement (fourni) + table de correspondance (tâche 1.2)
// ---------------------------------------------------------------------------
let lignes, geoBrut, points, correspondance;
try {
  [lignes, geoBrut, points, correspondance] = await Promise.all([
    d3.csv("../data/dataset.csv", d3.autoType),
    d3.json("../data/geographic_data.geojson"),
    d3.json("../data/etablissements_enseignement_osm.geojson"),
    d3.csv("table_correspondance.csv")           // nom_source,nom_geo
  ]);
} catch (err) {
  const boite = document.getElementById("erreur");
  boite.style.display = "block";
  document.getElementById("etat").style.display = "none";
  boite.textContent = "Données introuvables : ouvrez la page avec un serveur local, depuis la racine du TP. Détail : " + err.message;
  throw err;
}
console.log("Le kit fonctionne :", lignes.length, "lignes,", geoBrut.features.length, "polygones,", points.features.length, "points.");

// Nombres en français : espace fine insécable pour les milliers, virgule décimale.
const fr = d3.formatLocale({decimal: ",", thousands: " ", grouping: [3], currency: ["", ""]});
const fEntier = fr.format(",.0f");
const f1 = fr.format(".1f");
const f2 = fr.format(".2f");

// ---------------------------------------------------------------------------
// Tâche 1.2 : jointure attributaire (polygones à gauche, tableau à droite)
// ---------------------------------------------------------------------------
console.group("Tâche 1.2 — Jointure attributaire");

// 1) Diagnostic AVANT correction : clés sans partenaire, dans les deux sens.
const nomsGeo = new Set(geoBrut.features.map(f => f.properties.adm1_name));
const nomsTableau = new Set(lignes.map(d => d.wilaya));
const tableauSansPolygone = [...nomsTableau].filter(n => !nomsGeo.has(n));
const polygonesSansLigne = [...nomsGeo].filter(n => !nomsTableau.has(n));
console.log("Clés du tableau sans polygone :", tableauSansPolygone);   // Guidimakha, Nouakchott-Nord/-Ouest/-Sud, Total
console.log("Polygones sans ligne :", polygonesSansLigne);              // Guidimagha, Nouakchott Nord/Ouest/Sud
console.log("Avant correction : jointure interne =",
  geoBrut.features.filter(f => nomsTableau.has(f.properties.adm1_name)).length,
  "lignes ; jointure à gauche = 15 lignes dont", polygonesSansLigne.length, "sans donnée");

// 2) Correction sans toucher aux fichiers : table nom_source -> nom_geo.
const versNomGeo = new Map(correspondance.map(d => [d.nom_source, d.nom_geo]));
// La ligne « Total » n'est pas une wilaya : on la retire de la jointure, mais on la garde comme
// valeur nationale de référence (on n'a PAS le droit de la recalculer comme moyenne des 15 taux).
const national = lignes.find(d => d.wilaya === "Total");
const donnees = lignes
  .filter(d => d.wilaya !== "Total")
  .map(d => ({...d, nom_geo: versNomGeo.get(d.wilaya) ?? d.wilaya}));

// d3.index lève une erreur s'il trouve une clé en double : c'est voulu (cardinalité 1:1 exigée).
const indexDonnees = d3.index(donnees, d => d.nom_geo);

// 3) Jointure à gauche : chaque polygone reçoit sa ligne (ou null s'il n'en a pas).
const geo = rembobinerPourD3(geoBrut);   // anneaux remis dans le sens attendu par d3-geo
const wilayas = geo.features.map(f => ({
  pcode: f.properties.adm1_pcode,
  nom: f.properties.adm1_name,
  surface: f.properties.area_sqkm,
  feature: f,
  d: indexDonnees.get(f.properties.adm1_name) ?? null
}));

// 4) Les trois contrôles demandés.
const nbJoints = wilayas.filter(w => w.d !== null).length;
const sansDonnee = wilayas.filter(w => w.d === null).map(w => w.nom);
const nbDoublons = donnees.length - new Set(donnees.map(d => d.nom_geo)).size;
const nonUtilisees = donnees.filter(d => !nomsGeo.has(d.nom_geo)).map(d => d.wilaya);
console.log(`Contrôle 1 : ${nbJoints} objets joints sur ${wilayas.length} polygones`);
console.log(`Contrôle 2 : ${sansDonnee.length} polygone(s) sans donnée`, sansDonnee);
console.log(`Contrôle 3 : ${nbDoublons} clé(s) en double ; lignes non utilisées :`, nonUtilisees);
console.log("Après correction : jointure interne =", nbJoints, "; jointure à gauche =", wilayas.length);
if (sansDonnee.length || nbDoublons || nonUtilisees.length) {
  // On ne s'arrête pas en silence : message visible dans la page.
  const boite = document.getElementById("erreur");
  boite.style.display = "block";
  boite.textContent = `Jointure incomplète : sans donnée = ${sansDonnee.join(", ") || "aucune"} ; ` +
    `doublons = ${nbDoublons} ; lignes non jointes = ${nonUtilisees.join(", ") || "aucune"}.`;
  console.error(boite.textContent);
}
console.groupEnd();

// ---------------------------------------------------------------------------
// Tâche 1.3 : jointure spatiale points -> wilayas (n:1) avec d3.geoContains
// ---------------------------------------------------------------------------
console.group("Tâche 1.3 — Jointure spatiale");
console.log("Contrôle des anneaux : aire max d'une wilaya =",
  d3.max(geo.features, f => d3.geoArea(f)).toFixed(4), "sr (attendu ≪ 0,1)");
console.log("Sans rembobinage : aire max =", d3.max(geoBrut.features, f => d3.geoArea(f)).toFixed(2),
  "sr (≥ 4π ≈ 12,57 : chaque anneau entoure « tout le reste du globe »)");

const comptes = new Map(wilayas.map(w => [w.nom, {total: 0, universites: 0}]));
const horsWilaya = [];
for (const p of points.features) {
  const w = geo.features.find(f => d3.geoContains(f, p.geometry.coordinates));
  if (!w) { horsWilaya.push(p); continue; }         // à compter, pas à ignorer
  const c = comptes.get(w.properties.adm1_name);
  c.total += 1;
  if (p.properties.amenity === "university") c.universites += 1;
}
const sommeComptes = d3.sum([...comptes.values()], c => c.total);
console.table([...comptes].map(([nom, c]) => ({wilaya: nom, etablissements: c.total, universites: c.universites}))
  .sort((a, b) => d3.ascending(a.wilaya, b.wilaya)));
console.log(`Somme des comptes = ${sommeComptes} ; hors wilaya = ${horsWilaya.length} ; ` +
  `total = ${sommeComptes + horsWilaya.length} (attendu ${points.features.length})`);
console.log("Exemples de points hors wilaya (lon, lat) :",
  horsWilaya.slice(0, 5).map(p => `${p.properties.osm_id} [${p.geometry.coordinates.map(v => v.toFixed(3))}]`));

// Essai SANS rembobinerPourD3 (consigne 3) : on teste 20 points seulement, c'est assez pour voir le problème.
const essai = points.features.slice(0, 20)
  .map(p => geoBrut.features.filter(f => d3.geoContains(f, p.geometry.coordinates)).length);
console.log("Sans rembobinage, nombre de wilayas « contenant » chacun des 20 premiers points :", essai.join(" "),
  "→ chaque point est « dans » 14 wilayas (toutes sauf la sienne), ou dans les 15 s'il est hors du pays : absurde.");
for (const w of wilayas) w.osm = comptes.get(w.nom);
console.groupEnd();

// ---------------------------------------------------------------------------
// Tâche 1.4 : absolu, part, taux, densité
// ---------------------------------------------------------------------------
console.group("Tâche 1.4 — Quatre mesures");
for (const w of wilayas) {
  const d = w.d;
  w.chomeurs = d.actifs_14_64 - d.occupes_14_64;                       // nombre absolu (dénominateur : aucun)
  w.partEmplois = 100 * d.occupes_14_64 / national.occupes_14_64;     // part (dénominateur : emplois du pays)
  w.emploisPour1000 = 1000 * d.occupes_14_64 / d.pop_14_64;           // taux (dénominateur : 14-64 ans)
  w.densite = d.population / w.surface;                                 // densité (dénominateur : km²)
  w.chomageRecalcule = 100 * w.chomeurs / d.actifs_14_64;              // contrôle
}
const exemples = ["Hodh Chargui", "Nouakchott Nord"].map(n => wilayas.find(w => w.nom === n));
console.table(exemples.map(w => ({
  wilaya: w.nom,
  "chômeurs (nombre)": fEntier(w.chomeurs),
  "part des emplois du pays (%)": f2(w.partEmplois),
  "emplois pour 1 000 (14-64 ans)": f1(w.emploisPour1000),
  "densité (hab./km²)": f1(w.densite),
  "chômage recalculé (%)": f2(w.chomageRecalcule),
  "chômage du fichier (%)": f2(w.d.taux_chomage_14_64)
})));
const ecartMax = d3.max(wilayas, w => Math.abs(w.chomageRecalcule - w.d.taux_chomage_14_64));
console.log("Écart max entre chômage recalculé et fichier, 15 wilayas :", ecartMax.toFixed(3), "point");
console.groupEnd();
// Choix : taux d'occupation (occupés ÷ 14-64 ans). Il répond à « quelle chance a une personne d'âge actif
// d'avoir un emploi ? », sans dépendre de la taille de la wilaya (≠ nombre, ≠ part) ni de la décision de
// chercher un emploi (≠ taux de chômage, qui baisse quand beaucoup de personnes sont inactives).

// ---------------------------------------------------------------------------
// Tâche 1.5 : trois classifications, 5 classes
// ---------------------------------------------------------------------------
const valeur = w => w.d ? w.d.taux_occupation_14_64 : null;
const valeurs = wilayas.map(valeur).filter(v => v != null);
const k = 5;
const couleurs = d3.schemeBlues[k];   // séquentielle, une teinte : clair = faible, foncé = élevé
const echelles = {
  jenks: d3.scaleThreshold().domain(seuilsJenks(valeurs, k)).range(couleurs),
  quantiles: d3.scaleQuantile().domain(valeurs).range(couleurs),
  egaux: d3.scaleQuantize().domain(d3.extent(valeurs)).range(couleurs)
};
const seuilsDe = m => m === "jenks" ? echelles.jenks.domain()
  : m === "quantiles" ? echelles.quantiles.quantiles() : echelles.egaux.thresholds();
const noms = {jenks: "ruptures naturelles (Jenks)", quantiles: "quantiles", egaux: "intervalles égaux"};

console.group("Tâche 1.5 — Seuils et effectifs par classe");
console.table(Object.keys(echelles).map(m => {
  const s = seuilsDe(m);
  const parClasse = couleurs.map(c => wilayas.filter(w => echelles[m](valeur(w)) === c).length);
  return {methode: noms[m], seuils: s.map(f2).join(" | "), "wilayas par classe": parClasse.join(" / ")};
}));
console.groupEnd();

// ---------------------------------------------------------------------------
// Tâche 1.6 : la carte publiable
// ---------------------------------------------------------------------------
document.getElementById("valeur-nationale").textContent = f1(national.taux_occupation_14_64) + " %";
const L = 900, H = 720;
const svg = d3.select("#carte").append("svg")
  .attr("viewBox", `0 0 ${L} ${H}`)
  .attr("role", "img")
  .attr("aria-labelledby", "titre");

// Motif hachuré pour « donnée absente » (jamais un gris qui ressemblerait à une petite valeur).
svg.append("defs").append("pattern")
  .attr("id", "hachures").attr("patternUnits", "userSpaceOnUse").attr("width", 6).attr("height", 6)
  .attr("patternTransform", "rotate(45)")
  .call(p => p.append("rect").attr("width", 6).attr("height", 6).attr("fill", "#fff"))
  .call(p => p.append("line").attr("x1", 0).attr("y1", 0).attr("x2", 0).attr("y2", 6)
    .attr("stroke", "#8a8f99").attr("stroke-width", 2));

const projection = d3.geoEqualEarth().fitExtent([[250, 10], [L - 10, H - 10]], geo);   // aires égales
const chemin = d3.geoPath(projection);

// Carton (inset) pour Nouakchott : 3 wilayas de moins de 650 km² chacune, invisibles à l'échelle du pays.
const nkc = {type: "FeatureCollection", features: geo.features.filter(f => f.properties.adm1_name.startsWith("Nouakchott"))};
const cadre = {x0: 20, y0: 430, x1: 250, y1: 700};
const projCarton = d3.geoEqualEarth().fitExtent([[cadre.x0 + 10, cadre.y0 + 30], [cadre.x1 - 10, cadre.y1 - 10]], nkc);
const cheminCarton = d3.geoPath(projCarton);

const gCarte = svg.append("g");
const gCarton = svg.append("g");
const gEtiquettes = svg.append("g");
const gLegende = svg.append("g").attr("transform", "translate(20, 30)");

function remplissage(w, m) {
  const v = valeur(w);
  return v == null ? "url(#hachures)" : echelles[m](v);   // tester == null AVANT l'échelle (TD 2)
}

function dessiner(m) {
  gCarte.selectAll("path")
    .data(wilayas, w => w.pcode)
    .join("path")
    .attr("class", "wilaya")
    .attr("d", w => chemin(w.feature))
    .attr("fill", w => remplissage(w, m))
    .selectAll("title").data(w => [w]).join("title")
    .text(w => `${w.nom} : ${f1(valeur(w))} %`);

  // Carton Nouakchott
  gCarton.selectAll("*").remove();
  gCarton.append("rect").attr("class", "carton-cadre")
    .attr("x", cadre.x0).attr("y", cadre.y0).attr("width", cadre.x1 - cadre.x0).attr("height", cadre.y1 - cadre.y0);
  gCarton.append("text").attr("class", "leg-titre").attr("x", cadre.x0 + 8).attr("y", cadre.y0 + 18)
    .text("Nouakchott (agrandi)");
  gCarton.selectAll("path.wilaya")
    .data(wilayas.filter(w => w.nom.startsWith("Nouakchott")), w => w.pcode)
    .join("path").attr("class", "wilaya")
    .attr("d", w => cheminCarton(w.feature))
    .attr("fill", w => remplissage(w, m));
  gCarton.selectAll("text.etiquette")
    .data(wilayas.filter(w => w.nom.startsWith("Nouakchott")), w => w.pcode)
    .join("text").attr("class", "etiquette").attr("text-anchor", "middle")
    .attr("transform", w => `translate(${cheminCarton.centroid(w.feature)})`)
    .call(t => t.selectAll("tspan").remove())
    .call(t => t.append("tspan").attr("x", 0).attr("dy", "-0.2em").text(w => w.nom.replace("Nouakchott ", "")))
    .call(t => t.append("tspan").attr("class", "valeur").attr("x", 0).attr("dy", "1.2em").text(w => f1(valeur(w)) + " %"));
  // Trait de rappel : de la vraie position de Nouakchott vers le carton
  const [nx, ny] = chemin.centroid(nkc);
  gCarton.append("path").attr("class", "rappel")
    .attr("d", `M${nx},${ny} L${cadre.x1},${cadre.y0 + 40}`);
  gCarton.append("circle").attr("cx", nx).attr("cy", ny).attr("r", 9).attr("fill", "none").attr("stroke", "#5b6372");

  // Étiquettes directes des 12 autres wilayas (nom + valeur) : message lisible sans survol.
  const decalages = {"Guidimagha": [10, 14], "Gorgol": [4, 0], "Brakna": [0, 2], "Trarza": [-10, 6], "Inchiri": [6, 0]};
  gEtiquettes.selectAll("text")
    .data(wilayas.filter(w => !w.nom.startsWith("Nouakchott")), w => w.pcode)
    .join("text").attr("class", "etiquette").attr("text-anchor", "middle")
    .attr("transform", w => {
      const [x, y] = chemin.centroid(w.feature), [dx, dy] = decalages[w.nom] ?? [0, 0];
      return `translate(${x + dx},${y + dy})`;
    })
    .call(t => t.selectAll("tspan").remove())
    .call(t => t.append("tspan").attr("x", 0).attr("dy", "-0.2em").text(w => w.nom))
    .call(t => t.append("tspan").attr("class", "valeur").attr("x", 0).attr("dy", "1.15em").text(w => f1(valeur(w)) + " %"));

  dessinerLegende(m);
  document.getElementById("source").innerHTML =
    `<b>Source</b>&nbsp;: ANSADE, RGPH 2023, « Indicateurs démographiques et socioéconomiques niveau Wilayas » ` +
    `(data/dataset.csv, colonne taux_occupation_14_64, déclaratif). Limites&nbsp;: COD-AB Mauritanie v03, ANSADE / OCHA (2024), simplifiées. ` +
    `Projection Equal Earth (aires égales). Classification&nbsp;: ${noms[m]}, ${k} classes. ` +
    `Pas d'échelle ni de flèche du nord&nbsp;: carte d'un seul pays, nord en haut, et l'échelle d'Equal Earth varie avec la latitude, ` +
    `donc une barre unique serait fausse sur une partie de la carte. <b>Réalisation</b>&nbsp;: Vatma, 6 décembre 2026.`;
}

function dessinerLegende(m) {
  gLegende.selectAll("*").remove();
  const s = seuilsDe(m), [mn, mx] = d3.extent(valeurs);
  const bornes = [mn, ...s, mx];
  gLegende.append("text").attr("class", "leg-titre").text("Taux d'occupation, 14-64 ans (%)");
  gLegende.append("text").attr("class", "leg-note").attr("y", 16).text(`Classes : ${noms[m]}`);
  const nbParClasse = couleurs.map(c => wilayas.filter(w => valeur(w) != null && echelles[m](valeur(w)) === c).length);
  const items = couleurs.map((c, i) => ({
    c,
    // scaleThreshold : x est dans la classe i si seuil[i-1] ≤ x < seuil[i] → borne haute exclue
    texte: i < k - 1 ? `${f1(bornes[i])} à moins de ${f1(bornes[i + 1])}`
      : bornes[i] === bornes[i + 1] ? `${f1(bornes[i])} (valeur isolée)` : `${f1(bornes[i])} à ${f1(bornes[i + 1])}`,
    n: nbParClasse[i]
  })).reverse();   // foncé (élevé) en haut
  const g = gLegende.selectAll("g.item").data(items).join("g").attr("class", "item")
    .attr("transform", (d, i) => `translate(0, ${30 + i * 24})`);
  g.append("rect").attr("width", 22).attr("height", 18).attr("fill", d => d.c).attr("stroke", "#9aa0ab");
  g.append("text").attr("class", "leg-texte").attr("x", 30).attr("y", 13)
    .text(d => `${d.texte}  (${d.n} wilaya${d.n > 1 ? "s" : ""})`);
  const yAbs = 30 + k * 24 + 4;
  gLegende.append("rect").attr("y", yAbs).attr("width", 22).attr("height", 18).attr("fill", "url(#hachures)").attr("stroke", "#9aa0ab");
  gLegende.append("text").attr("class", "leg-texte").attr("x", 30).attr("y", yAbs + 13)
    .text(`Donnée absente (aucune wilaya ici)`);
  gLegende.append("text").attr("class", "leg-note").attr("y", yAbs + 40)
    .text(`Moyenne nationale : ${f1(national.taux_occupation_14_64)} % (ligne « Total » du fichier)`);
  gLegende.append("text").attr("class", "leg-note").attr("y", yAbs + 56)
    .text("Plus foncé = plus de personnes de 14-64 ans en emploi");
}

// Méthode : paramètre d'URL (?methode=quantiles) ou menu déroulant ; Jenks par défaut.
const choix = document.getElementById("methode");
const depart = new URLSearchParams(location.search).get("methode");
if (depart && echelles[depart]) choix.value = depart;
choix.addEventListener("change", () => dessiner(choix.value));
dessiner(choix.value);

document.getElementById("etat").textContent =
  `Jointure vérifiée : ${nbJoints} wilayas jointes, ${sansDonnee.length} sans donnée, ${nbDoublons} doublon. ` +
  `Établissements OSM : ${sommeComptes} dans une wilaya + ${horsWilaya.length} hors wilaya = ${sommeComptes + horsWilaya.length}.`;
