// Partie 2 : Mon récit interactif en D3.
// Reprend la jointure vérifiée de la partie 1, puis : carte + classement liés (clé = P-code),
// infobulle (souris, clavier, toucher), comparaison de deux wilayas, bascule taux / effectifs,
// filtre urbain / rural, et un nuage de points qui peut contredire ma thèse.

// ---------------------------------------------------------------------------
// 0. Chargement, avec message d'erreur clair
// ---------------------------------------------------------------------------
let lignes, geoBrut, correspondance;
try {
  [lignes, geoBrut, correspondance] = await Promise.all([
    d3.csv("../data/dataset.csv", d3.autoType),
    d3.json("../data/geographic_data.geojson"),
    d3.csv("table_correspondance.csv")
  ]);
} catch (err) {
  const boite = document.getElementById("erreur");
  boite.style.display = "block";
  document.getElementById("etat").style.display = "none";
  boite.textContent = "Données introuvables : ouvrez la page avec un serveur local, depuis la racine du TP. Détail : " + err.message;
  throw err;
}

const fr = d3.formatLocale({decimal: ",", thousands: " ", grouping: [3], currency: ["", ""]});
const fEntier = fr.format(",.0f");
const f1 = fr.format(".1f");
const fCompact = v => v >= 1000 ? fr.format(",.0f")(Math.round(v / 1000)) + " k" : fEntier(v);

// ---------------------------------------------------------------------------
// 1. Jointure à gauche vérifiée (même méthode que la partie 1)
// ---------------------------------------------------------------------------
const versNomGeo = new Map(correspondance.map(d => [d.nom_source, d.nom_geo]));
const national = lignes.find(d => d.wilaya === "Total");                  // référence, pas une wilaya
const indexDonnees = d3.index(
  lignes.filter(d => d.wilaya !== "Total").map(d => ({...d, nom_geo: versNomGeo.get(d.wilaya) ?? d.wilaya})),
  d => d.nom_geo);                                                         // erreur si clé en double
const geo = rembobinerPourD3(geoBrut);
const wilayas = geo.features.map(f => {
  const d = indexDonnees.get(f.properties.adm1_name) ?? null;
  return {pcode: f.properties.adm1_pcode, nom: f.properties.adm1_name, feature: f, d,
    nkc: f.properties.adm1_name.startsWith("Nouakchott")};
});
const sansDonnee = wilayas.filter(w => !w.d);
console.log(`Jointure : ${wilayas.length - sansDonnee.length} wilayas jointes, ${sansDonnee.length} sans donnée.`);
if (sansDonnee.length) {
  const boite = document.getElementById("erreur");
  boite.style.display = "block";
  boite.textContent = "Wilayas sans donnée après jointure : " + sansDonnee.map(w => w.nom).join(", ");
  throw new Error(boite.textContent);
}
for (const w of wilayas) {
  w.chomeurs = w.d.actifs_14_64 - w.d.occupes_14_64;
  w.partUrbaine = 100 * w.d.population_urbaine / w.d.population;
  w.partUniversite = 100 * w.d.part_universite_10_plus;   // proportion (0-1) -> % : attention aux unités (Q5)
}
const natChomeurs = national.actifs_14_64 - national.occupes_14_64;

// ---------------------------------------------------------------------------
// 2. L'état partagé : la SEULE source de vérité. Les événements le modifient,
//    les fonctions de dessin le lisent. Aucune vue ne « surveille » une autre.
// ---------------------------------------------------------------------------
const etat = {indicateur: "occupation", mesure: "taux", milieu: "ensemble", axeX: "urbain", survol: null, selection: []};
const SEUIL_PETITE_POP = 20000;   // en dessous, un taux repose sur trop peu d'habitants : on avertit

// Description de ce qui est affiché, déduite de l'état.
function config() {
  const occ = etat.indicateur === "occupation";
  const col = occ ? "taux_occupation_14_64"
    : etat.milieu === "ensemble" ? "taux_chomage_14_64" : `taux_chomage_14_64_${etat.milieu}`;
  const milieuTxt = etat.milieu === "ensemble" ? "" : ` (milieu ${etat.milieu})`;
  const c = {
    colonne: col,
    taux: w => w.d[col],                                   // peut valoir null (rural à Nouakchott)
    tauxNational: national[col],
    nomTaux: (occ ? "Taux d'occupation des 14-64 ans" : "Taux de chômage des 14-64 ans") + milieuTxt,
    palette: occ ? d3.schemeBlues : d3.schemeOranges,     // bleu = emploi (plus = mieux) ; orange = chômage (plus = pire)
    // population sur laquelle repose le taux (affichée dans l'infobulle, Q13)
    pop: w => occ ? w.d.pop_14_64 : etat.milieu === "ensemble" ? w.d.actifs_14_64
      : etat.milieu === "urbain" ? w.d.population_urbaine : w.d.population_rurale,
    nomPop: occ ? "personnes de 14-64 ans" : etat.milieu === "ensemble" ? "actifs de 14-64 ans"
      : `habitants du milieu ${etat.milieu} (tous âges ; le nombre d'actifs n'est pas dans le fichier)`
  };
  if (etat.mesure === "effectifs") {
    c.valeur = w => occ ? w.d.occupes_14_64 : w.chomeurs;
    c.valeurNationale = occ ? national.occupes_14_64 : natChomeurs;
    c.nomValeur = occ ? "Personnes de 14-64 ans en emploi" : "Chômeurs de 14-64 ans";
    c.unite = "personnes";
    c.format = fEntier;
  } else {
    c.valeur = c.taux;
    c.valeurNationale = c.tauxNational;
    c.nomValeur = c.nomTaux;
    c.unite = "%";
    c.format = v => f1(v) + " %";
  }
  const valeursTaux = wilayas.map(c.taux).filter(v => v != null);
  // Même échelle de couleur pour la carte, les barres et le nuage (un seul objet, pas une copie).
  c.couleur = d3.scaleThreshold().domain(seuilsJenks(valeursTaux, 5)).range(c.palette[5]);
  c.fill = w => c.taux(w) == null ? "url(#hachures)" : c.couleur(c.taux(w));   // tester == null d'abord
  c.petitePop = w => c.pop(w) != null && c.pop(w) < SEUIL_PETITE_POP;
  return c;
}

// ---------------------------------------------------------------------------
// 3. Infobulle et événements (partagés par toutes les vues)
// ---------------------------------------------------------------------------
const bulle = d3.select("#infobulle");
function texteBulle(w) {
  const c = config(), t = c.taux(w);
  const lignesBulle = [`<b>${w.nom}</b>`];
  if (t == null) lignesBulle.push(`${c.nomTaux} : <b>donnée absente</b> (pas de milieu ${etat.milieu} dans le fichier — ce n'est pas zéro)`);
  else lignesBulle.push(`${c.nomTaux} : <b>${f1(t)} %</b> (national : ${f1(c.tauxNational)} %)`);
  if (etat.mesure === "effectifs") lignesBulle.push(`${c.nomValeur} : <b>${fEntier(c.valeur(w))}</b>`);
  if (c.pop(w) != null) lignesBulle.push(`Calculé sur ${fEntier(c.pop(w))} ${c.nomPop}`);
  if (c.petitePop(w)) lignesBulle.push(`⚠ Moins de ${fEntier(SEUIL_PETITE_POP)} personnes : taux fragile`);
  return lignesBulle.join("<br>");
}
function montrerBulle(w, x, y) {
  bulle.html(texteBulle(w)).style("opacity", 1);
  const larg = bulle.node().offsetWidth;
  const xMax = window.scrollX + document.documentElement.clientWidth - larg - 8;
  bulle.style("left", Math.min(x + 14, xMax) + "px").style("top", (y + 14) + "px");
}
function cacherBulle() { bulle.style("opacity", 0); }

// Modificateurs d'état (les seuls endroits qui écrivent dans `etat`).
function definirSurvol(pcode) { etat.survol = pcode; majSurlignage(); }
function basculerSelection(pcode) {
  const s = etat.selection;
  if (s.includes(pcode)) etat.selection = s.filter(p => p !== pcode);       // re-clic : on retire
  else etat.selection = [...s, pcode].slice(-2);                            // 3e clic : la plus ancienne sort
  majSurlignage(); dessinerComparaison();
}

// Attache les mêmes comportements à n'importe quelle forme liée à une wilaya.
function rendreInteractif(sel, focusable = true, lie = true) {
  sel.attr("data-pcode", w => w.pcode)
    .classed("lie", lie)
    .attr("tabindex", focusable ? 0 : null)
    .attr("role", focusable ? "button" : null)
    .attr("aria-label", w => w.nom)
    .on("pointerenter", (ev, w) => { definirSurvol(w.pcode); if (ev.pointerType === "mouse") montrerBulle(w, ev.pageX, ev.pageY); })
    .on("pointermove", (ev, w) => { if (ev.pointerType === "mouse") montrerBulle(w, ev.pageX, ev.pageY); })
    .on("pointerleave", () => { definirSurvol(null); cacherBulle(); })
    .on("click", (ev, w) => {                       // souris ou tap au doigt : sélectionne
      basculerSelection(w.pcode);
      if (ev.pointerType !== "mouse") { const r = ev.currentTarget.getBoundingClientRect(); montrerBulle(w, r.left + window.scrollX + r.width / 2, r.top + window.scrollY + r.height / 2); }
    })
    .on("focus", (ev, w) => {                       // clavier : l'infobulle suit le focus
      definirSurvol(w.pcode);
      const r = ev.currentTarget.getBoundingClientRect();
      montrerBulle(w, r.left + window.scrollX + r.width / 2, r.top + window.scrollY + r.height / 2);
    })
    .on("blur", () => { definirSurvol(null); cacherBulle(); })
    .on("keydown", (ev, w) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); basculerSelection(w.pcode); } });
}

// Lit l'état et met à jour le surlignage dans TOUTES les vues (carte, carton, barres, nuage).
function majSurlignage() {
  d3.selectAll(".lie")
    .classed("survol", function () { return this.dataset.pcode === etat.survol; })
    .classed("choisi", function () { return etat.selection.includes(this.dataset.pcode); });
}

// ---------------------------------------------------------------------------
// 4. Vue 1 : la carte (Equal Earth) + carton Nouakchott ; aplats (taux) ou cercles (effectifs)
// ---------------------------------------------------------------------------
const LC = 560, HC = 560;
const svgCarte = d3.select("#vue-carte").append("svg").attr("viewBox", `0 0 ${LC} ${HC}`)
  .attr("aria-labelledby", "titre-vues");
svgCarte.append("defs").append("pattern")
  .attr("id", "hachures").attr("patternUnits", "userSpaceOnUse").attr("width", 6).attr("height", 6)
  .attr("patternTransform", "rotate(45)")
  .call(p => p.append("rect").attr("width", 6).attr("height", 6).attr("fill", "#fff"))
  .call(p => p.append("line").attr("y2", 6).attr("stroke", "#8a8f99").attr("stroke-width", 2));

const projection = d3.geoEqualEarth().fitExtent([[170, 8], [LC - 6, HC - 8]], geo);
const chemin = d3.geoPath(projection);
const cadre = {x0: 6, y0: 345, x1: 170, y1: HC - 8};
const nkcFC = {type: "FeatureCollection", features: wilayas.filter(w => w.nkc).map(w => w.feature)};
const projCarton = d3.geoEqualEarth().fitExtent([[cadre.x0 + 14, cadre.y0 + 26], [cadre.x1 - 14, cadre.y1 - 8]], nkcFC);
const cheminCarton = d3.geoPath(projCarton);

const gFonds = svgCarte.append("g");
const gCarton = svgCarte.append("g");
gCarton.append("rect").attr("x", cadre.x0).attr("y", cadre.y0).attr("width", cadre.x1 - cadre.x0)
  .attr("height", cadre.y1 - cadre.y0).attr("fill", "#fbfaf7").attr("stroke", "#9aa0ab");
gCarton.append("text").attr("class", "leg-titre").attr("x", cadre.x0 + 8).attr("y", cadre.y0 + 16).text("Nouakchott (agrandi)");
const [nx, ny] = chemin.centroid(nkcFC);
svgCarte.append("path").attr("d", `M${nx},${ny} L${cadre.x1},${cadre.y0 + 30}`)
  .attr("stroke", "#5b6372").attr("stroke-dasharray", "3 2").attr("fill", "none");
svgCarte.append("circle").attr("cx", nx).attr("cy", ny).attr("r", 7).attr("fill", "none").attr("stroke", "#5b6372");
const gFondsCarton = gCarton.append("g");
const gCercles = svgCarte.append("g");
const gLegCarte = svgCarte.append("g").attr("transform", "translate(8, 14)");

const centre = w => w.nkc ? cheminCarton.centroid(w.feature) : chemin.centroid(w.feature);

function dessinerCarte(c) {
  const effectifs = etat.mesure === "effectifs";
  // Aplats : un <path> par wilaya, clé = P-code. En effectifs, les aplats deviennent un fond neutre
  // (une surface colorée selon un nombre absolu tromperait : Q8) et les cercles portent le nombre.
  gFonds.selectAll("path")
    .data(wilayas, w => w.pcode)
    .join("path")
    .attr("class", "wilaya")
    .attr("d", w => chemin(w.feature))
    .call(s => rendreInteractif(s, !effectifs))
    .attr("tabindex", w => (!effectifs && !w.nkc) ? 0 : null)   // Nouakchott : focus dans le carton
    .transition().duration(500)
    .attr("fill", w => effectifs ? "#eceef2" : c.fill(w));
  gFondsCarton.selectAll("path")
    .data(wilayas.filter(w => w.nkc), w => w.pcode)
    .join("path")
    .attr("class", "wilaya")
    .attr("d", w => cheminCarton(w.feature))
    .call(s => rendreInteractif(s, !effectifs))
    .transition().duration(500)
    .attr("fill", w => effectifs ? "#eceef2" : c.fill(w));

  // Cercles proportionnels (aire ∝ effectif → d3.scaleSqrt, pas scaleLinear qui exagérerait les grands).
  const rayon = d3.scaleSqrt().domain([0, d3.max(wilayas, c.valeur)]).range([0, 30]);
  gCercles.selectAll("circle")
    .data(effectifs ? [...wilayas].sort((a, b) => c.valeur(b) - c.valeur(a)) : [], w => w.pcode)
    .join(
      enter => enter.append("circle").attr("class", "cercle")
        .attr("cx", w => centre(w)[0]).attr("cy", w => centre(w)[1]).attr("r", 0),
      update => update,
      exit => exit.transition().duration(400).attr("r", 0).remove()
    )
    .call(s => rendreInteractif(s, true))
    .attr("fill", w => c.fill(w))
    .transition().duration(600)
    .attr("r", w => rayon(c.valeur(w)));

  dessinerLegendeCarte(c, rayon);
}

function dessinerLegendeCarte(c, rayon) {
  gLegCarte.selectAll("*").remove();
  gLegCarte.append("text").attr("class", "leg-titre").text(etat.indicateur === "occupation" ? "Taux d'occupation (%)" : "Taux de chômage (%)");
  const s = c.couleur.domain(), vals = wilayas.map(c.taux).filter(v => v != null), [mn, mx] = d3.extent(vals);
  const b = [mn, ...s, mx];
  const items = c.palette[5].map((col, i) => ({col, t: i < 4 ? `${f1(b[i])} – < ${f1(b[i + 1])}` : b[i] === b[i + 1] ? `${f1(b[i])} (valeur isolée)` : `${f1(b[i])} – ${f1(b[i + 1])}`})).reverse();
  const g = gLegCarte.selectAll("g.it").data(items).join("g").attr("class", "it").attr("transform", (d, i) => `translate(0, ${10 + i * 19})`);
  g.append("rect").attr("width", 16).attr("height", 14).attr("fill", d => d.col).attr("stroke", "#9aa0ab");
  g.append("text").attr("class", "leg-texte").attr("x", 22).attr("y", 11).text(d => d.t);
  let y = 10 + 5 * 19;
  if (wilayas.some(w => c.taux(w) == null)) {
    gLegCarte.append("rect").attr("y", y).attr("width", 16).attr("height", 14).attr("fill", "url(#hachures)").attr("stroke", "#9aa0ab");
    gLegCarte.append("text").attr("class", "leg-texte").attr("x", 22).attr("y", y + 11).text("Donnée absente");
    gLegCarte.append("text").attr("class", "leg-texte").attr("x", 22).attr("y", y + 25).text("(pas de milieu rural)");
    y += 34;
  }
  gLegCarte.append("text").attr("class", "leg-texte").attr("y", y + 12).text("Jenks, 5 classes");
  if (etat.mesure === "effectifs") {   // légende de taille (bonus A, palier 1) : même scaleSqrt que la carte
    const refs = etat.indicateur === "occupation" ? [10000, 50000, 120000] : [5000, 25000, 70000];
    const gT = gLegCarte.append("g").attr("transform", `translate(40, ${y + 46 + rayon(refs[2]) * 2})`);
    gT.append("text").attr("class", "leg-titre").attr("x", -40).attr("y", -rayon(refs[2]) * 2 - 8)
      .text(etat.indicateur === "occupation" ? "En emploi (aire du cercle)" : "Chômeurs (aire du cercle)");
    gT.selectAll("circle").data(refs).join("circle")
      .attr("cy", v => -rayon(v)).attr("r", v => rayon(v)).attr("fill", "none").attr("stroke", "#5b6372");
    gT.selectAll("text.v").data(refs).join("text").attr("class", "leg-texte v")
      .attr("x", rayon(refs[2]) + 6).attr("y", v => -2 * rayon(v) + 4).text(v => fEntier(v));
  }
}

// ---------------------------------------------------------------------------
// 5. Vue 2 : le classement (barres horizontales triées), lié à la carte par la clé
// ---------------------------------------------------------------------------
const LB = 540, marge = {haut: 28, droite: 70, bas: 30, gauche: 150};
const HB = marge.haut + wilayas.length * 30 + marge.bas;
const svgBarres = d3.select("#vue-barres").append("svg").attr("viewBox", `0 0 ${LB} ${HB}`);
const gAxe = svgBarres.append("g").attr("class", "axe").attr("transform", `translate(0, ${HB - marge.bas})`);
const gBarres = svgBarres.append("g");
const gRef = svgBarres.append("g").attr("class", "ref");
const x = d3.scaleLinear().range([marge.gauche, LB - marge.droite]);
const y = d3.scaleBand().range([marge.haut, HB - marge.bas]).padding(0.22);

function dessinerBarres(c) {
  // Tri : valeurs décroissantes, données absentes en bas.
  const ordre = [...wilayas].sort((a, b) => d3.descending(c.valeur(a) ?? -Infinity, c.valeur(b) ?? -Infinity));
  y.domain(ordre.map(w => w.pcode));
  x.domain([0, d3.max(wilayas, c.valeur) * 1.02]).nice();
  const t = svgBarres.transition().duration(700);

  gAxe.transition(t).call(d3.axisBottom(x).ticks(5)
    .tickFormat(etat.mesure === "taux" ? v => fr.format(".0f")(v) + " %" : fCompact));

  // .data(wilayas, clé) puis .join() :
  //  - entrée : au premier dessin, un <g> est créé pour chacune des 15 wilayas (clé = P-code) ;
  //  - mise à jour : ensuite, chaque <g> existant retrouve SA wilaya par la clé, quel que soit l'ordre
  //    du tableau ; il glisse vers sa nouvelle position et sa barre change de longueur (transition) ;
  //  - sortie : vide ici (les 15 wilayas sont toujours présentes) ; si une wilaya disparaissait
  //    des données, son <g> serait supprimé.
  const g = gBarres.selectAll("g.barre")
    .data(wilayas, w => w.pcode)
    .join(enter => {
      const ge = enter.append("g").attr("class", "barre")
        .attr("transform", w => `translate(0, ${y(w.pcode)})`);
      ge.append("rect").attr("class", "fond-barre");
      ge.append("rect").attr("class", "b").attr("x", marge.gauche).attr("width", 0);
      ge.append("text").attr("class", "nom").attr("text-anchor", "end");
      ge.append("text").attr("class", "val");
      return ge;
    });
  g.call(s => rendreInteractif(s, true, false));   // le <g> reçoit les événements, la barre reçoit le surlignage
  g.select("rect.b").classed("lie", true).attr("data-pcode", w => w.pcode);
  g.transition(t).attr("transform", w => `translate(0, ${y(w.pcode)})`);
  g.select("rect.fond-barre").attr("x", 0).attr("width", LB).attr("height", y.bandwidth());
  g.select("rect.b").attr("height", y.bandwidth())
    .attr("stroke", w => c.taux(w) == null ? "#9aa0ab" : null)
    .transition(t)
    .attr("fill", w => c.fill(w))
    .attr("width", w => c.valeur(w) == null ? 34 : x(c.valeur(w)) - marge.gauche);
  g.select("text.nom").attr("x", marge.gauche - 6).attr("y", y.bandwidth() / 2).attr("dy", "0.35em")
    .text(w => (c.petitePop(w) ? "⚠ " : "") + w.nom);
  g.select("text.val").attr("y", y.bandwidth() / 2).attr("dy", "0.35em")
    .text(w => c.valeur(w) == null ? "absente" : c.format(c.valeur(w)))
    .transition(t)
    .attr("x", w => (c.valeur(w) == null ? marge.gauche + 34 : x(c.valeur(w))) + 4);

  // Trait de référence : la valeur nationale vient de la ligne « Total » (pas d'une moyenne des 15 taux).
  gRef.selectAll("*").remove();
  if (etat.mesure === "taux") {
    const xr = x(c.valeurNationale);
    gRef.append("line").attr("x1", xr).attr("x2", xr).attr("y1", marge.haut - 6).attr("y2", HB - marge.bas);
    gRef.append("text").attr("x", xr).attr("y", marge.haut - 10).attr("text-anchor", "middle")
      .text(`Mauritanie : ${f1(c.valeurNationale)} %`);
  }
}

// ---------------------------------------------------------------------------
// 6. Vue 3 : le contre-exemple (nuage de points), lié par la même clé et le même état
// ---------------------------------------------------------------------------
const LN = 900, HN = 440, mn = {haut: 20, droite: 110, bas: 46, gauche: 56};
const svgNuage = d3.select("#vue-nuage").append("svg").attr("viewBox", `0 0 ${LN} ${HN}`).attr("aria-labelledby", "titre-nuage");
const gAxeX = svgNuage.append("g").attr("class", "axe").attr("transform", `translate(0, ${HN - mn.bas})`);
const gAxeY = svgNuage.append("g").attr("class", "axe").attr("transform", `translate(${mn.gauche}, 0)`);
const gRefN = svgNuage.append("g").attr("class", "ref");
const gPoints = svgNuage.append("g");
const gNoms = svgNuage.append("g");
const gAnnot = svgNuage.append("g");
const titreAxeX = svgNuage.append("text").attr("class", "leg-texte").attr("x", LN - mn.droite).attr("y", HN - 8).attr("text-anchor", "end");
const titreAxeY = svgNuage.append("text").attr("class", "leg-texte").attr("x", mn.gauche + 4).attr("y", mn.haut - 6);
const axesX = {
  urbain: {v: w => w.partUrbaine, nat: 100 * national.population_urbaine / national.population, nom: "Part de la population urbaine (%) — RGPH 2023"},
  universite: {v: w => w.partUniversite, nat: 100 * national.part_universite_10_plus, nom: "Part des 10 ans et plus de niveau université (%) — RGPH 2023"}
};

const gauche = new Set(["Dakhlet Nouadhibou", "Hodh El Gharbi", "Brakna", "Hodh Chargui"]);   // étiquettes à gauche pour limiter les chevauchements
const decalY = {"Hodh Chargui": -9, "Hodh El Gharbi": 9, "Assaba": -7, "Guidimagha": 9};   // écarte les étiquettes trop proches
function dessinerNuage(c) {
  const ax = axesX[etat.axeX];
  const pts = wilayas.filter(w => c.taux(w) != null);   // on n'invente pas de valeur pour les absents
  const xs = d3.scaleLinear().domain([0, etat.axeX === "urbain" ? 100 : d3.max(wilayas, ax.v) * 1.05]).nice().range([mn.gauche, LN - mn.droite]);
  const ys = d3.scaleLinear().domain(d3.extent(pts, c.taux)).nice().range([HN - mn.bas, mn.haut]);
  const r = d3.scaleSqrt().domain([0, d3.max(wilayas, w => w.d.pop_14_64)]).range([0, 24]);
  const t = svgNuage.transition().duration(700);
  gAxeX.transition(t).call(d3.axisBottom(xs).ticks(8).tickFormat(v => fr.format(".0f")(v) + " %"));
  gAxeY.transition(t).call(d3.axisLeft(ys).ticks(6).tickFormat(v => fr.format(".0f")(v) + " %"));
  titreAxeX.text(ax.nom);
  titreAxeY.text(`${c.nomTaux} — RGPH 2023 (aire = population de 14-64 ans)`);

  gRefN.selectAll("*").remove();
  gRefN.append("line").attr("x1", xs(ax.nat)).attr("x2", xs(ax.nat)).attr("y1", mn.haut).attr("y2", HN - mn.bas);
  gRefN.append("line").attr("x1", mn.gauche).attr("x2", LN - mn.droite).attr("y1", ys(c.tauxNational)).attr("y2", ys(c.tauxNational));
  gRefN.append("text").attr("x", mn.gauche + 4).attr("y", ys(c.tauxNational) - 5).attr("text-anchor", "start").text(`Mauritanie : ${f1(c.tauxNational)} %`);
  gRefN.append("text").attr("x", xs(ax.nat) - 4).attr("y", HN - mn.bas - 6).attr("text-anchor", "end").text(`Mauritanie : ${f1(ax.nat)} %`);

  gPoints.selectAll("circle")
    .data(pts.sort((a, b) => b.d.pop_14_64 - a.d.pop_14_64), w => w.pcode)   // grands derrière, petits devant
    .join(enter => enter.append("circle").attr("class", "cercle").attr("r", 0)
      .attr("cx", w => xs(ax.v(w))).attr("cy", w => ys(c.taux(w))))
    .call(s => rendreInteractif(s, true))
    .transition(t)
    .attr("cx", w => xs(ax.v(w))).attr("cy", w => ys(c.taux(w)))
    .attr("r", w => r(w.d.pop_14_64)).attr("fill", w => c.fill(w));

  gNoms.selectAll("text")
    .data(pts, w => w.pcode)
    .join("text").attr("class", "etiquette")
    .text(w => w.nom.replace("Nouakchott ", "NKC "))
    .attr("text-anchor", w => gauche.has(w.nom) ? "end" : "start")
    .transition(t)
    .attr("x", w => xs(ax.v(w)) + (gauche.has(w.nom) ? -1 : 1) * (r(w.d.pop_14_64) + 3)).attr("y", w => ys(c.taux(w)) + 4 + (decalY[w.nom] ?? 0));

  // Deux annotations (bonus C, palier 1) : le message se lit sans survol, dans la vue par défaut.
  gAnnot.selectAll("*").remove();
  if (etat.indicateur === "occupation" && etat.axeX === "urbain") {
    const nn = wilayas.find(w => w.nom === "Nouakchott Nord"), inc = wilayas.find(w => w.nom === "Inchiri");
    const annoter = (w, dx, dy, txt) => {
      const [px, py] = [xs(ax.v(w)), ys(c.taux(w))];
      gAnnot.append("path").attr("class", "annot-trait").attr("d", `M${px},${py} L${px + dx},${py + dy}`);
      const tx = gAnnot.append("text").attr("class", "annot").attr("x", px + dx).attr("y", py + dy + (dy > 0 ? 12 : -4))
        .attr("text-anchor", dx < 0 ? "end" : "start");
      txt.forEach((l, i) => tx.append("tspan").attr("x", px + dx).attr("dy", i ? "1.2em" : 0).text(l));
    };
    annoter(nn, -70, -48, [`Nouakchott Nord : ${f1(nn.partUrbaine)} % urbain,`,
      `mais ${f1(nn.d.taux_occupation_14_64)} % en emploi (${fEntier(nn.d.pop_14_64)} personnes de 14-64 ans)`]);
    annoter(inc, -60, 10, [`Inchiri : ${f1(inc.d.taux_occupation_14_64)} %, le taux le plus haut,`,
      `sur ${fEntier(inc.d.pop_14_64)} personnes de 14-64 ans seulement`]);
  }
}

// ---------------------------------------------------------------------------
// 7. Comparaison de deux wilayas (tableau)
// ---------------------------------------------------------------------------
function dessinerComparaison() {
  const boite = d3.select("#comparaison");
  const choix = etat.selection.map(p => wilayas.find(w => w.pcode === p));
  if (!choix.length) { boite.html('<p class="petit">Aucune wilaya choisie. Cliquez sur une wilaya (carte ou barre), puis sur une deuxième.</p>'); return; }
  const nat = {nom: "Mauritanie (ligne Total)", d: national, chomeurs: natChomeurs};
  const cols = [...choix, nat];
  const pct = v => v == null ? "absente" : f1(v) + " %";
  const lignesT = [
    ["Population résidente", w => fEntier(w.d.population)],
    ["Population de 14-64 ans", w => fEntier(w.d.pop_14_64)],
    ["Personnes en emploi (14-64)", w => fEntier(w.d.occupes_14_64)],
    ["Chômeurs (14-64)", w => fEntier(w.chomeurs)],
    ["Taux d'activité", w => pct(w.d.taux_activite_14_64)],
    ["Taux d'occupation", w => pct(w.d.taux_occupation_14_64)],
    ["Taux de chômage", w => pct(w.d.taux_chomage_14_64)],
    ["… milieu urbain", w => pct(w.d.taux_chomage_14_64_urbain)],
    ["… milieu rural", w => pct(w.d.taux_chomage_14_64_rural)],
    ["Taux de chômage des femmes", w => pct(w.d.taux_chomage_14_64_femmes)],
    ["Part de niveau université (10 ans +)", w => pct(100 * w.d.part_universite_10_plus)]
  ];
  boite.html("");
  const table = boite.append("table").attr("class", "comparaison");
  table.append("thead").append("tr").selectAll("th").data(["", ...cols.map(w => w.nom)]).join("th").text(d => d);
  table.append("tbody").selectAll("tr").data(lignesT).join("tr")
    .selectAll("td").data(([lib, fn]) => [lib, ...cols.map(fn)]).join("td").text(d => d);
  boite.append("p").attr("class", "petit")
    .text(choix.length < 2 ? "Choisissez une deuxième wilaya pour comparer." : "Un 3e clic remplace la wilaya choisie la première. Source : RGPH 2023 (dataset.csv).");
  boite.append("button").attr("type", "button").text("Effacer la sélection")
    .on("click", () => { etat.selection = []; majSurlignage(); dessinerComparaison(); });
}

// ---------------------------------------------------------------------------
// 8. Une seule fonction de mise à jour qui lit l'état et redessine tout
// ---------------------------------------------------------------------------
function miseAJour() {
  const c = config();
  d3.select("#titre-vues").text(etat.mesure === "taux"
    ? `${c.nomTaux}, par wilaya, 2023 (%)`
    : `${c.nomValeur}, par wilaya, 2023 (nombre de personnes ; couleur = ${c.nomTaux.toLowerCase()})`);
  d3.select("#titre-nuage").text(etat.axeX === "urbain"
    ? `Plus urbain ne veut pas dire plus d'emploi : ${c.nomTaux.toLowerCase()} selon la part urbaine`
    : `${c.nomTaux} selon la part de diplômés du supérieur`);
  // Avertissement : taux reposant sur une petite population (seuil annoncé).
  const fragiles = wilayas.filter(w => c.taux(w) != null && c.petitePop(w));
  const absents = wilayas.filter(w => c.taux(w) == null);
  const msgs = [];
  if (fragiles.length) msgs.push(`⚠ ${fragiles.map(w => `${w.nom} (${fEntier(c.pop(w))} ${etat.milieu === "ensemble" ? "pers." : "hab."})`).join(", ")} : ` +
    `ce taux repose sur moins de ${fEntier(SEUIL_PETITE_POP)} ${etat.milieu === "ensemble" ? "personnes" : "habitants"}. À ne pas mettre en titre.`);
  if (absents.length) msgs.push(`Hachures = donnée absente, pas zéro : ${absents.map(w => w.nom).join(", ")} n'ont pas de milieu ${etat.milieu} dans le recensement.`);
  d3.select("#avertissement").style("display", msgs.length ? "block" : "none").html(msgs.join("<br>"));
  // Le milieu n'existe que pour le taux de chômage (pas d'effectifs par milieu dans le fichier).
  const milieuActif = etat.indicateur === "chomage" && etat.mesure === "taux";
  d3.selectAll("input[name=milieu]").property("disabled", !milieuActif);
  d3.selectAll("#fs-milieu label").classed("off", !milieuActif);
  d3.select("#aide-milieu").text(milieuActif ? "" :
    "Le filtre urbain / rural ne s'applique qu'au taux de chômage en % (le fichier ne donne ni taux d'occupation ni effectifs par milieu).");
  dessinerCarte(c);
  dessinerBarres(c);
  dessinerNuage(c);
  majSurlignage();
  d3.select("#legende-texte").text(`Couleurs : ruptures naturelles de Jenks, 5 classes, calculées sur les ${wilayas.filter(w => c.taux(w) != null).length} valeurs disponibles ; ` +
    `la même échelle colore la carte, les barres et le nuage. Trait pointillé : valeur nationale (ligne « Total » du fichier).`);
}

// Commandes -> état -> miseAJour
d3.selectAll("input[name=indicateur]").on("change", ev => { etat.indicateur = ev.target.value; if (etat.indicateur === "occupation") { etat.milieu = "ensemble"; d3.select("input[name=milieu][value=ensemble]").property("checked", true); } miseAJour(); });
d3.selectAll("input[name=mesure]").on("change", ev => { etat.mesure = ev.target.value; if (etat.mesure === "effectifs") { etat.milieu = "ensemble"; d3.select("input[name=milieu][value=ensemble]").property("checked", true); } miseAJour(); });
d3.selectAll("input[name=milieu]").on("change", ev => { etat.milieu = ev.target.value; miseAJour(); });
d3.selectAll("input[name=axex]").on("change", ev => { etat.axeX = ev.target.value; miseAJour(); });

// État initial éventuel par l'URL (pratique pour les captures) : ?indicateur=chomage&mesure=effectifs&milieu=rural
const params = new URLSearchParams(location.search);
for (const cle of ["indicateur", "mesure", "milieu", "axeX"]) {
  const v = params.get(cle);
  if (v) { etat[cle] = v; d3.select(`input[name=${cle.toLowerCase()}][value=${v}]`).property("checked", true); }
}

// Contexte et conclusion (chiffres lus dans le fichier, pas tapés à la main)
const nN = wilayas.find(w => w.nom === "Nouakchott Nord"), nS = wilayas.find(w => w.nom === "Nouakchott Sud");
const hc = wilayas.find(w => w.nom === "Hodh Chargui"), inc = wilayas.find(w => w.nom === "Inchiri");
d3.select("#chiffres").selectAll("div").data([
  [f1(national.taux_activite_14_64) + " %", "des 14-64 ans sont actifs (taux d'activité)"],
  [f1(national.taux_occupation_14_64) + " %", "des 14-64 ans déclarent un emploi (taux d'occupation)"],
  [f1(national.taux_chomage_14_64) + " %", "des actifs se déclarent au chômage (taux de chômage)"],
  [fEntier(national.pop_14_64), "personnes de 14 à 64 ans dans le pays"]
]).join("div").attr("class", "chiffre").html(d => `<b>${d[0]}</b><span>${d[1]}</span>`);
d3.select("#conclusion").html(
  `<b>Observation</b> : en 2023, le taux d'occupation va de ${f1(d3.min(wilayas, w => w.d.taux_occupation_14_64))} % (Adrar) ` +
  `à ${f1(inc.d.taux_occupation_14_64)} % (Inchiri). <b>Ma thèse est nuancée</b> : le nord-ouest minier et portuaire est bien en tête, ` +
  `mais « urbain » ne suffit pas — Nouakchott Nord (${f1(nN.d.taux_occupation_14_64)} %) et Sud (${f1(nS.d.taux_occupation_14_64)} %) ` +
  `sont sous Hodh Chargui (${f1(hc.d.taux_occupation_14_64)} %), et y concentrent ${fEntier(nN.chomeurs + nS.chomeurs)} chômeurs déclarés, ` +
  `${f1(100 * (nN.chomeurs + nS.chomeurs) / natChomeurs)} % du total national. <b>Hypothèse</b> (non prouvée ici) : en ville, l'emploi passe par le salariat ` +
  `et la recherche d'emploi se déclare davantage ; en milieu rural, l'agriculture et l'élevage comptent comme emploi. ` +
  `Il faudrait une enquête emploi par milieu et par type d'emploi pour trancher.`);
d3.select("#source").html(`<b>Sources</b> : ANSADE, RGPH 2023, indicateurs par wilaya (data/dataset.csv ; réponses déclarées, 14-64 ans). ` +
  `Limites : COD-AB Mauritanie v03, ANSADE / OCHA (2024), simplifiées. Projection Equal Earth (aires égales). ` +
  `Réalisation : Vatma, Master DEML, 6 décembre 2026. Code : starter/partie2.js.`);

miseAJour();
dessinerComparaison();
document.getElementById("etat").textContent = `Données chargées et jointure vérifiée : ${wilayas.length} wilayas, 0 sans donnée.`;
