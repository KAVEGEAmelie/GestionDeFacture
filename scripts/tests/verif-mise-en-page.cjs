// Vérificateur automatique de mise en page des PDF.
// Usage : npm run verif:pdf
//
// Génère tous les types de documents à partir d'une base temporaire remplie
// avec les données de test (+ cas difficiles : fiches vierges, services très
// longs, ancien format), relève la position de chaque texte écrit dans les
// PDF et signale :
//   - MARGE         : texte qui dépasse la marge gauche ou droite ;
//   - PIED DE PAGE  : texte du contenu écrit sur le pied de page ;
//   - CHEVAUCHEMENT : deux textes qui se superposent.
// Les PDF sont conservés pour un contrôle visuel (chemin affiché à la fin).
// Code de sortie 1 s'il reste au moins un problème.
const fs = require('fs');
const os = require('os');
const path = require('path');
const h = require('./harness.cjs');

const babel = h.req('@babel/core');
const compiler = (fichier, stubs = {}) => {
  const { code } = babel.transformSync(fs.readFileSync(path.join(h.root, fichier), 'utf8'), {
    babelrc: false, configFile: false, filename: path.basename(fichier),
    plugins: [h.req.resolve('@babel/plugin-transform-modules-commonjs')],
  });
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', code)((n) => stubs[n] || h.req(n), mod, mod.exports);
  return mod.exports;
};

// --- Relevé des textes écrits dans chaque document ---------------------------
// Chaque document créé par le générateur voit sa méthode text() enveloppée
// (jsPDF la définit sur l'instance, pas sur le prototype).
const jspdf = h.req('jspdf');
const releves = new WeakMap(); // document jsPDF -> textes écrits
function JsPDFInstrumente(...args) {
  const doc = new jspdf.jsPDF(...args);
  const textOriginal = doc.text;
  doc.text = function text(...params) { return releverTexte.call(this, textOriginal, ...params); };
  return doc;
}
JsPDFInstrumente.API = jspdf.jsPDF.API;
const moduleJsPDF = { ...jspdf, __esModule: true, default: JsPDFInstrumente, jsPDF: JsPDFInstrumente };

function releverTexte(textOriginal, contenu, x, y, options, ...reste) {
  if (typeof x === 'number' && typeof y === 'number') {
    const lignes = (Array.isArray(contenu) ? contenu : [contenu]).map(String);
    const taille = this.getFontSize();
    const hauteurLigne = (taille * this.getLineHeightFactor()) / this.internal.scaleFactor;
    const align = (options && options.align) || 'left';
    const page = this.internal.getCurrentPageInfo().pageNumber;
    const liste = releves.get(this) || [];
    lignes.forEach((ligne, i) => {
      if (!ligne.trim()) return;
      const largeur = this.getTextWidth(ligne);
      const gauche = align === 'center' ? x - largeur / 2 : align === 'right' ? x - largeur : x;
      const base = y + i * hauteurLigne;
      // Boîte du texte : hauteur des majuscules au-dessus de la ligne de base, petit jambage dessous
      const capitale = (taille * 0.72) / this.internal.scaleFactor;
      liste.push({ page, texte: ligne, gauche, droite: gauche + largeur, haut: base - capitale, bas: base + capitale * 0.22, base });
    });
    releves.set(this, liste);
  }
  return textOriginal.call(this, contenu, x, y, options, ...reste);
}

const MARGE = 12;
const TOLERANCE = 0.6; // mm
// Textes du pied de page commun (autorisés sous le filet)
const estPiedDePage = (t) => /^Page \d+ \/ \d+$/.test(t) || /- Page \d+ \/ \d+$/.test(t)
  || /^Votre partenaire en réseaux informatiques,$/.test(t) || /^télécommunications et sécurité électronique\.$/.test(t);

const controler = (doc) => {
  const largeurPage = doc.internal.pageSize.getWidth();
  const hauteurPage = doc.internal.pageSize.getHeight();
  const filetPied = hauteurPage - 24;
  const textes = releves.get(doc) || [];
  const problemes = [];
  textes.forEach((t) => {
    if (t.gauche < MARGE - TOLERANCE || t.droite > largeurPage - MARGE + TOLERANCE) {
      problemes.push(`page ${t.page} — MARGE : « ${t.texte.slice(0, 60)} » dépasse (${t.gauche.toFixed(1)} → ${t.droite.toFixed(1)} mm)`);
    }
    if (!estPiedDePage(t.texte) && t.bas > filetPied - 0.3) {
      problemes.push(`page ${t.page} — PIED DE PAGE : « ${t.texte.slice(0, 60)} » écrit sur le pied de page`);
    }
  });
  for (let i = 0; i < textes.length; i += 1) {
    for (let j = i + 1; j < textes.length; j += 1) {
      const a = textes[i];
      const b = textes[j];
      if (a.page !== b.page) continue;
      const recouvreX = Math.min(a.droite, b.droite) - Math.max(a.gauche, b.gauche);
      const recouvreY = Math.min(a.bas, b.bas) - Math.max(a.haut, b.haut);
      if (recouvreX > TOLERANCE && recouvreY > TOLERANCE) {
        problemes.push(`page ${a.page} — CHEVAUCHEMENT : « ${a.texte.slice(0, 40)} » et « ${b.texte.slice(0, 40)} »`);
      }
    }
  }
  return problemes;
};

// --- Documents à générer ------------------------------------------------------
(async () => {
  const sortie = fs.mkdtempSync(path.join(os.tmpdir(), 'verif-mise-en-page-'));
  const app = h.createApp();
  globalThis.window = { electronAPI: app.api };
  const png = fs.readFileSync(path.join(h.root, 'src/assets/logo.png'));
  const logo = { dataUrl: `data:image/png;base64,${png.toString('base64')}`, width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
  const P = compiler('src/utils/pdfGenerator.js', { './logo': { getLogoDataURL: async () => logo }, jspdf: moduleJsPDF });
  const T = compiler('src/utils/donneesTest.js');
  await T.insererDonneesTest(() => {});
  const call = app.call;
  const parametres = call('parametres:getAll');

  const documents = [];
  const ajouter = (nom, generer) => documents.push({ nom, generer });

  call('proformas:getAll').forEach((p) => {
    const full = call('proformas:getById', p.id);
    ajouter(`Proforma ${full.numero}`, () => P.generateProformaPDF(full, parametres, { withCachet: full.avec_cachet === 1 }));
  });
  call('factures:getAll').forEach((f) => {
    const full = call('factures:getById', f.id);
    ajouter(`Facture ${full.numero}`, () => P.generateFacturePDF(full, parametres));
    call('factureSituations:getByFacture', f.id).forEach((s, i, toutes) => {
      const jusquIci = toutes.slice(0, i + 1);
      ajouter(`Situation ${s.numero}`, () => P.generateFactureSituationPDF(s, full, parametres, {
        estPremiere: i === 0,
        cumulTaux: jusquIci.reduce((n, x) => n + x.taux, 0),
        cumulTtc: jusquIci.reduce((n, x) => n + x.montant_ttc, 0),
      }));
    });
  });
  call('avoirs:getAll').forEach((a) => ajouter(`Avoir ${a.numero}`, () => P.generateAvoirPDF(call('avoirs:getById', a.id), parametres)));
  call('bordereaux:getAll').forEach((b) => ajouter(`Bordereau ${b.numero}`, () => P.generateBordereauPDF(call('bordereaux:getById', b.id), parametres)));
  call('appelsOffres:getAll').forEach((ao) => {
    const full = call('appelsOffres:getById', ao.id);
    ajouter(`Appel d'offre ${full.numero}`, () => P.generateProformaPDF(full, parametres, { titre: "APPEL D'OFFRE", sommeIntro: 'Arrêtée la présente offre à la somme de :', withCachet: true }));
    ajouter(`Lettre de soumission ${full.numero}`, () => P.generateLettreSoumissionPDF(full, parametres));
    ajouter(`Enveloppes ${full.numero}`, () => P.generateEnveloppesPDF(full, parametres));
  });
  call('attestations:getAll').forEach((a) => ajouter(`Attestation ${a.numero}`, () => P.generateAttestationPDF(a, parametres)));
  call('rapports:getAll').forEach((r) => ajouter(`Rapport ${r.numero}`, () => P.generateRapportPDF(call('rapports:getById', r.id), parametres)));
  const generateurFiche = (f) => ({ v11: P.generateInterventionV11PDF, recap: P.generateInterventionRecapPDF }[f.modele] || P.generateInterventionPDF);
  call('interventions:getAll').forEach((f) => ajouter(`Fiche ${f.modele || 'simplifie'} ${f.numero}`, () => generateurFiche(f)(f, parametres)));
  call('tva:getStats').versements.forEach((v) => ajouter(`Versement OTR ${v.numero}`, () => P.generateTvaVersementDetailPDF(v, parametres)));

  // Cas difficiles
  const longues = Array.from({ length: 22 }, (_, i) => ({
    action: `Action ${i + 1} : remplacement et paramétrage d'un équipement avec un libellé assez long pour passer sur deux lignes`,
    controle: i % 2 ? 'Contrôle de fonctionnement après remise en service' : '', resultat: i % 3 ? '' : 'ok',
    date: '2026-03-12', technicien: i % 2 ? 'Afi DOSSOU' : '', pieces: i % 4 ? '' : 'Pièce de rechange (1)',
  }));
  const detail = [
    { service: 'Petit service', actions: [{ action: 'Une action', controle: 'OK ?' }] },
    { service: 'Service avec un nom assez long pour passer sur plusieurs lignes', actions: longues },
    { service: 'Dernier service', actions: [{ action: 'Fin', controle: 'Contrôle final' }] },
  ];
  ajouter('Fiche récapitulative vierge', () => P.generateInterventionRecapPDF({ modele: 'recap' }, parametres));
  ajouter('Fiche récapitulative très longue', () => P.generateInterventionRecapPDF({ modele: 'recap', client_nom: 'Client test', recap_services: detail }, parametres));
  ajouter('Fiche récapitulative ancien format', () => P.generateInterventionRecapPDF({
    modele: 'recap', client_nom: 'Client test', periode: 'entre janvier et octobre',
    recap_lignes: [{ service: 'Ancien service', prestations: 'Ancienne prestation', controle: 'Contrôle', resultat: 'ok' }],
  }, parametres));
  ajouter('Fiche simplifiée vierge', () => P.generateInterventionPDF({}, parametres));
  ajouter('Fiche V11 vierge', () => P.generateInterventionV11PDF({}, parametres));
  ajouter('Fiche V11 avec détail très long', () => P.generateInterventionV11PDF({ modele: 'v11', client_nom: 'Client test', recap_services: detail }, parametres));
  ajouter('Fiche simplifiée avec détail très long', () => P.generateInterventionPDF({ client_nom: 'Client test', recap_services: detail }, parametres));

  let nbProblemes = 0;
  let nbDocuments = 0;
  for (const { nom, generer } of documents) {
    nbDocuments += 1;
    let doc;
    try {
      doc = await generer();
    } catch (e) {
      nbProblemes += 1;
      console.log(`✗ ${nom} : ERREUR de génération — ${e.message}`);
      continue;
    }
    const fichier = `${String(nbDocuments).padStart(2, '0')}-${nom.replace(/[^\p{L}\p{N}]+/gu, '-')}.pdf`;
    fs.writeFileSync(path.join(sortie, fichier), Buffer.from(doc.output('arraybuffer')));
    const problemes = controler(doc);
    const pages = doc.internal.getNumberOfPages();
    if (problemes.length) {
      nbProblemes += problemes.length;
      console.log(`✗ ${nom} (${pages} p.) : ${problemes.length} problème(s)`);
      problemes.slice(0, 12).forEach((p) => console.log(`    - ${p}`));
      if (problemes.length > 12) console.log(`    … et ${problemes.length - 12} autre(s)`);
    } else {
      console.log(`✓ ${nom} (${pages} p.)`);
    }
  }
  app.close();
  console.log(`\n${nbDocuments} document(s) contrôlé(s), ${nbProblemes} problème(s).`);
  console.log(`PDF générés : ${sortie}`);
  process.exit(nbProblemes ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
