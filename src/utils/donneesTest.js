// Données de test : remplit tous les modules de l'application en passant par
// les mêmes fonctions que l'interface (calculs, TVA, numérotation et règles
// métier identiques à une saisie réelle). Réservé au mode développement.

const api = () => window.electronAPI;

// Date AAAA-MM-JJ décalée de `jours` par rapport à aujourd'hui (heure locale).
const ilYa = (jours) => {
  const d = new Date();
  d.setDate(d.getDate() - jours);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const CLIENTS = [
  { nom: 'SOCIÉTÉ TOGOLAISE DE COTON', adresse: 'BP 219, Lomé', telephone: '+228 22 21 33 44', email: 'contact@sotoco.tg', nif: '1000123456', tva_applicable: true },
  { nom: 'MINISTÈRE DES TRAVAUX PUBLICS', adresse: 'Avenue de la Présidence, Lomé', telephone: '+228 22 21 55 66', email: 'courrier@mtp.gouv.tg', nif: '1000234567', tva_applicable: true },
  { nom: 'HÔTEL SARAKAWA', adresse: 'Boulevard du Mono, Lomé', telephone: '+228 22 27 65 90', email: 'reception@sarakawa.tg', nif: '1000345678', tva_applicable: true },
  { nom: 'PHARMACIE DU GOLFE', adresse: 'Rue du Commerce, Lomé', telephone: '+228 90 11 22 33', email: 'pharmagolfe@example.tg', nif: '1000456789', tva_applicable: false },
  { nom: 'ECOBANK TOGO', adresse: '20 Avenue Sylvanus Olympio, Lomé', telephone: '+228 22 21 72 14', email: 'info@ecobank.tg', nif: '1000567890', tva_applicable: true },
  { nom: 'UNIVERSITÉ DE LOMÉ', adresse: 'Boulevard Eyadéma, Lomé', telephone: '+228 22 25 50 94', email: 'rectorat@univ-lome.tg', nif: '1000678901', tva_applicable: true },
  { nom: 'GARAGE MODERNE SARL', adresse: 'Zone portuaire, Lomé', telephone: '+228 91 44 55 66', email: 'garagemoderne@example.tg', nif: '1000789012', tva_applicable: false },
  { nom: 'CLINIQUE BIASA', adresse: "Rue de l'OCAM, Lomé", telephone: '+228 22 21 32 87', email: 'accueil@biasa.tg', nif: '1000890123', tva_applicable: true },
];

const PRODUITS = [
  { designation: 'Câble réseau Cat6 (rouleau 305m)', prix_unitaire: 85000, unite: 'Rouleau', description: 'Câble UTP Cat6 certifié' },
  { designation: 'Switch 24 ports Gigabit', prix_unitaire: 145000, unite: 'Unité', description: 'Switch manageable rackable' },
  { designation: "Point d'accès Wi-Fi 6", prix_unitaire: 95000, unite: 'Unité', description: 'AP plafonnier double bande' },
  { designation: 'Onduleur 1500VA', prix_unitaire: 125000, unite: 'Unité', description: 'Onduleur line-interactive' },
  { designation: 'Caméra IP dôme 4MP', prix_unitaire: 78000, unite: 'Unité', description: 'Vision nocturne 30 m, PoE' },
  { designation: 'NVR 16 canaux', prix_unitaire: 265000, unite: 'Unité', description: 'Enregistreur réseau avec disque 4 To' },
  { designation: 'Écran de supervision 43"', prix_unitaire: 185000, unite: 'Unité', description: 'Moniteur 4K pour vidéosurveillance' },
  { designation: 'Baie de brassage 42U', prix_unitaire: 350000, unite: 'Unité', description: 'Armoire rack avec ventilation' },
  { designation: 'Panneau de brassage 24 ports', prix_unitaire: 45000, unite: 'Unité', description: 'Patch panel Cat6' },
  { designation: 'Prise réseau RJ45 double', prix_unitaire: 8500, unite: 'Unité', description: 'Prise murale avec plastron' },
  { designation: 'Goulotte 40x60 (barre 2m)', prix_unitaire: 4500, unite: 'Barre', description: 'Goulotte PVC blanche' },
  { designation: 'Installation et configuration', prix_unitaire: 50000, unite: 'Forfait', description: "Main d'œuvre technique" },
  { designation: 'Maintenance annuelle', prix_unitaire: 300000, unite: 'Forfait', description: 'Contrat de maintenance préventive' },
  { designation: 'Serveur tour Xeon 32Go', prix_unitaire: 1250000, unite: 'Unité', description: 'Serveur de fichiers avec RAID' },
  { designation: 'Licence antivirus (poste)', prix_unitaire: 15000, unite: 'Licence', description: 'Protection endpoint 1 an' },
];

// Proformas : [client, objet, il y a N jours, TVA, prestations, remise, cachet, lignes]
// lignes : [index produit, quantité, section, description]
const PROFORMAS = [
  [0, 'Fourniture et installation de matériel réseau', 120, true, 150000, 0, true,
    [[0, 2, '', '-Câble UTP Cat6 certifié classe E\n-Gaine LSZH'], [1, 2, '', ''], [11, 1, '', '-Pose et brassage\n-Recette avec rapport de tests']]],
  [1, "Mise en place d'un système de vidéosurveillance", 110, true, 0, 50000, false,
    [[4, 8, '', 'Vision nocturne infrarouge 30 m'], [5, 1, '', ''], [6, 1, '', '']]],
  [2, 'Extension du réseau Wi-Fi des chambres', 100, true, 100000, 0, true,
    [[2, 12, 'LOT 1 : FOURNITURES', ''], [9, 12, 'LOT 1 : FOURNITURES', ''], [11, 3, 'LOT 2 : TRAVAUX ET SERVICES', 'Configuration du portail captif']]],
  [3, 'Sécurisation du poste de caisse', 95, false, 0, 0, false,
    [[3, 1, '', ''], [14, 3, '', '']]],
  [4, 'Aménagement de la salle serveur', 90, true, 300000, 100000, true,
    [[7, 1, 'LOT 1 : FOURNITURES', '-Armoire rack 19" 42U\n-4 ventilateurs de toit'], [8, 2, 'LOT 1 : FOURNITURES', ''], [3, 2, 'LOT 1 : FOURNITURES', ''], [12, 1, 'LOT 2 : TRAVAUX ET SERVICES', '']]],
  [5, 'Câblage informatique du bâtiment C', 80, true, 200000, 0, true,
    [[0, 6, '', ''], [9, 40, '', ''], [10, 60, '', ''], [8, 4, '', '']]],
  [6, 'Fourniture de postes et licences', 70, false, 0, 0, false,
    [[14, 10, '', ''], [11, 1, '', '']]],
  [7, "Installation d'un serveur de fichiers", 60, true, 150000, 0, true,
    [[13, 1, '', "-Processeur Xeon 8 cœurs\n-32 Go ECC\n-RAID 5 (6 To utiles)"], [3, 1, '', ''], [11, 2, '', '']]],
  [0, 'Maintenance du parc informatique', 45, true, 0, 0, false,
    [[12, 1, '', 'Deux visites préventives par an']]],
  [4, 'Renouvellement des caméras du siège', 30, true, 0, 0, true,
    [[4, 6, '', ''], [11, 1, '', '']]],
  [2, 'Onduleurs pour la réception', 20, true, 0, 25000, false,
    [[3, 3, '', '']]],
  [5, 'Équipement de la salle de cours', 10, true, 50000, 0, true,
    [[2, 2, '', ''], [6, 1, '', '']]],
];

const INTERVENTIONS = [
  {
    date: ilYa(40), intervenant: 'Kossi AMEGAN', heure_arrivee: '08:30',
    client_nom: 'ECOBANK TOGO', client_contact: '+228 22 21 72 14',
    marque_modele: 'Cisco Catalyst 2960', num_serie: 'FOC1932X0K4',
    description_probleme: "Coupures intermittentes du réseau au 2e étage de l'agence.",
    travaux_realises: 'Recertification des liens, remplacement de trois jarretières, reconfiguration du switch.',
    materiels: '3 jarretières Cat6 2 m',
    statut_final: 'Résolu',
    details: {
      modele: 'simplifie',
      services: ['Service informatique', 'Guichets'],
      categorie: ['Réseau informatique'], equipements: ['Switch', 'Câblage'],
      nom_demandeur: 'M. TOGBE', responsable_client: 'M. TOGBE (Resp. IT)',
      diagnostic: 'Jarretières pincées lors de travaux électriques, boucle sur un brassage provisoire.',
      travaux_types: ['Réparation', 'Configuration', 'Test réseau'],
      recommandations: "Remplacer le switch d'étage (fin de support).", fin: '12:15',
    },
  },
  {
    date: ilYa(25), intervenant: 'Afi DOSSOU', heure_arrivee: '09:00',
    client_nom: 'PHARMACIE DU GOLFE', client_contact: '+228 90 11 22 33',
    marque_modele: 'HP ProDesk 400 G6', num_serie: 'CZC1234ABC',
    description_probleme: 'Poste de caisse lent, surchauffe et extinctions inopinées.',
    travaux_realises: 'Sauvegarde des données, nettoyage, pâte thermique, ajout de 8 Go de RAM.',
    materiels: [
      { designation: 'Pâte thermique Arctic MX-4', qte: '1', etat: 'Neuf', ref: 'Tube 4 g' },
      { designation: 'Barrette RAM 8Go DDR4', qte: '1', etat: 'Neuf', ref: 'Garantie 12 mois' },
    ],
    statut_final: 'Résolu provisoirement',
    details: {
      modele: 'v11',
      services: ['Comptoir principal'],
      nom_demandeur: 'Mme AKOSSIWA', responsable_client: 'Mme AKOSSIWA (Gérante)',
      nature: ['Panne', 'Maintenance préventive'],
      equipements: ['Ordinateur bureau', 'Windows/Système', 'Sauvegarde'],
      accessoires: "Câble d'alimentation, clavier, souris", etat_reception: 'Moyen',
      diagnostic: 'Dissipateur encrassé, disque dur dégradé (SMART), mémoire insuffisante.',
      tests: ['Démarrage OK', 'Sauvegarde OK', 'Tests concluants'],
      backup_before: 'Oui', donnees: ['Documents', 'Base de données'], donnees_autres: 'Historique des ventes',
      securite: ['Antivirus contrôlé', 'Mises à jour'],
      data_obs: 'Sauvegarde intégrale vérifiée avant intervention.',
      equip_final: 'En service', fin: '12:30', duree: '3h30',
      prochaine_action: 'Remplacer le disque dur par un SSD',
      recommandations: 'Sauvegarde automatique quotidienne sur support externe.',
      obs_client: 'Poste nettement plus rapide.',
    },
  },
  {
    date: ilYa(5), intervenant: 'Yao KPOTUFE', heure_arrivee: '07:45',
    client_nom: 'UNIVERSITÉ DE LOMÉ', client_contact: '+228 22 25 50 94',
    marque_modele: 'Dell PowerEdge R740', num_serie: 'SVCTAG-7XK9Q',
    description_probleme: 'Panne du Wi-Fi du campus nord après un orage, onduleur en défaut.',
    travaux_realises: "Remplacement de l'injecteur PoE, de deux bornes Wi-Fi et des batteries de l'onduleur.",
    materiels: 'Bornes Wi-Fi 6 (2), injecteur PoE+ (1), batteries 12V 9Ah (2)',
    statut_final: 'À poursuivre',
    details: {
      modele: 'simplifie',
      services: ['Bâtiment C — salle serveurs', 'Scolarité', 'Bibliothèque'],
      categorie: ['Informatique', 'Réseau informatique'], equipements: ['Serveur', 'Wi-Fi', 'Onduleur'],
      nom_demandeur: 'Dr KODJO', responsable_client: 'Dr KODJO (DSI)',
      diagnostic: 'Surtension : injecteur PoE et deux bornes détruits, commutateur cœur instable.',
      travaux_types: ['Remplacement de pièce', 'Installation', 'Test réseau'],
      recommandations: 'Parafoudre en tête de tableau et redondance du cœur de réseau.', fin: '17:15',
    },
  },
];

const LISTES = {
  technicien: ['Kossi AMEGAN', 'Afi DOSSOU', 'Yao KPOTUFE', 'Komlan EDORH'],
  site_service: ['Service informatique', 'Guichets', 'Comptoir principal', 'Scolarité', 'Bibliothèque', 'Comptabilité'],
  demandeur: ['M. TOGBE', 'Mme AKOSSIWA', 'Dr KODJO'],
  responsable_client: ['M. TOGBE (Resp. IT)', 'Mme AKOSSIWA (Gérante)', 'Dr KODJO (DSI)'],
};

// Exemple réel CHP-Kpalimé : proforma découpée en sections (une par service)
// et fiche d'intervention récapitulative liée, en partie remplie.
const CHP_SECTIONS = [
  ['Maison du Directeur – Wi-Fi', 'Liaison et accès Wi-Fi', [
    ['Antenne émettrice M5', 'Unité', 1, 95000], ['Câble SFTP Cat.6 Outdoor', 'Mètre', 30, 1500],
    ["Support d'antenne (mât)", 'Unité', 1, 25000], ["Main-d'œuvre", 'Forfait', 1, 30000]]],
  ['Caisse principale – PC', 'Démarrage, logiciel et impression', [
    ['Disque dur 500 Go', 'Unité', 1, 35000], ['Windows 11 et Office 2019 avec licences', 'Unité', 1, 60000],
    ['Installation et paramétrage de GESTHOPITAL et des imprimantes', 'Forfait', 1, 25000]]],
  ['Bureau CDVA – PC', 'Démarrage et données', [
    ['Disque dur 500 Go', 'Unité', 1, 35000], ['Windows 11 et Office 2019 avec licences', 'Unité', 1, 60000],
    ["Récupération et restauration des données, entretien général de l'unité centrale", 'Forfait', 1, 30000]]],
  ['Surveillante de la pharmacie – PC', 'Démarrage, logiciel et impression', [
    ['Disque dur 500 Go', 'Unité', 1, 35000], ['Windows 11 et Office 2019 avec licences', 'Unité', 1, 60000],
    ['Installation et paramétrage de GESTPOVE et des imprimantes', 'Forfait', 1, 25000]]],
  ['Secrétariat général – Canon IR 2530i', 'Qualité des copies', [
    ['Tambour', 'Unité', 1, 45000], ['Raclette', 'Unité', 1, 15000], ['Rouleau de charge', 'Unité', 1, 20000],
    ["Main-d'œuvre", 'Forfait', 1, 15000]]],
  ['Secrétariat du Directeur – HP M402dn', 'Alimentation papier et impression', [
    ['Patins de prise papier', 'Unité', 1, 10000], ['Écran', 'Unité', 1, 25000], ["Main-d'œuvre", 'Forfait', 1, 10000]]],
  ['Laboratoire – HP M404dn et onduleur', 'Impression et autonomie onduleur', [
    ['Écran', 'Unité', 1, 25000], ['Patins de prise papier', 'Unité', 1, 10000],
    ["Entretien général et main-d'œuvre", 'Forfait', 1, 15000], ['Batterie onduleur Eton 9E 2 kVA', 'Unité', 4, 30000]]],
];

export async function insererExempleFicheRecap(a = api()) {
  const nomClient = 'CHP-Kpalimé';
  const clients = await a.clients.getAll();
  const client = clients.find((c) => c.nom === nomClient)
    || await a.clients.create({ nom: nomClient, adresse: 'Kpalimé', telephone: '+228 24 41 00 00', email: '', nif: '', tva_applicable: true });
  const objet = 'Maintenance corrective et remise en état des équipements informatiques, réseau et bureautiques.';
  const proforma = await a.proformas.create({
    date: ilYa(200), client_id: client.id, objet, prestations: 0, remise: 0, avec_cachet: true, tva_applicable: true,
    lignes: CHP_SECTIONS.flatMap(([section, , articles]) => articles.map(([designation, unite, quantite, prix]) => ({
      produit_id: null, designation, unite, quantite, prix_unitaire: prix, montant: quantite * prix, section_titre: section, description: '',
    }))),
  });
  const p = await a.proformas.getById(proforma.id);
  // Un service par section, une action par ligne de proforma (comme le
  // pré-remplissage). Les deux premiers services sont remplis dans
  // l'application (résultats, dates, technicien, pièces), les autres à la main.
  const recapServices = CHP_SECTIONS.map(([service, controle, articles], i) => ({
    service,
    valid_nom: i === 0 ? 'Kodjo AMEGAN' : '',
    valid_date: i === 0 ? ilYa(40) : '',
    actions: articles.map(([d, , q], j) => ({
      action: q > 1 ? `${d} (quantité ${q})` : d,
      controle: j === articles.length - 1 ? controle : '',
      resultat: i === 0 ? 'ok' : (i === 1 && j === 0 ? 'a_verifier' : ''),
      date: i <= 1 ? ilYa(60 - j) : '',
      technicien: i <= 1 ? 'Koffi KAVEGE' : '',
      pieces: i === 1 && j === 0 ? 'Disque dur 500 Go (1)' : '',
    })),
  }));
  const services = recapServices.map((s) => s.service);
  const details = {
    modele: 'recap', services, proforma_id: p.id, proforma_numero: p.numero, proforma_date: p.date,
    // Période calculée automatiquement à partir des dates des actions
    periode: '', periode_debut: '', periode_fin: '', objet, recap_services: recapServices,
    recommandations: [
      'Afin de garantir la durabilité des équipements et la sécurité des données, In-Tel Services recommande :',
      '• Maintenance préventive au moins une fois par trimestre et maintenance curative en cas de besoin.',
      '• Installation d’un antivirus professionnel régulièrement mis à jour sur chaque poste informatique.',
      '• Installation d’un onduleur adapté à chaque poste afin de prévenir la détérioration des disques durs et de limiter les risques de perte de données liés aux perturbations électriques.',
      '• Sauvegarde régulière et sécurisée des données professionnelles.',
      '• Mise à jour périodique des systèmes d’exploitation et des logiciels.',
    ].join('\n'),
    appreciation: '', observations_globales: '',
    signataire_its_nom: 'Koffi KAVEGE', signataire_its_date: '', signataire_client_nom: '', signataire_client_date: '',
  };
  return a.interventions.create({
    date: ilYa(30), intervenant: 'Koffi KAVEGE', client_nom: nomClient, client_adresse: services.join(', '),
    client_contact: '+228 24 41 00 00', description_probleme: objet, statut_final: '', ...details, details,
  });
}

export async function insererDonneesTest(onEtape = () => {}) {
  const a = api();
  const resume = {};
  const compter = (cle, n = 1) => { resume[cle] = (resume[cle] || 0) + n; };
  const etape = async (nom, fn) => {
    onEtape(nom);
    try {
      return await fn();
    } catch (error) {
      throw new Error(`${nom} : ${error.message || error}`);
    }
  };

  // ---- Clients (réutilisés s'ils existent déjà) ----
  const clientIds = await etape('Clients', async () => {
    const existants = await a.clients.getAll();
    const ids = [];
    for (const c of CLIENTS) {
      const trouve = existants.find((e) => e.nom === c.nom);
      if (trouve) ids.push(trouve.id);
      else { ids.push((await a.clients.create(c)).id); compter('clients'); }
    }
    return ids;
  });

  // ---- Produits (réutilisés s'ils existent déjà) ----
  const produits = await etape('Produits', async () => {
    const existants = await a.produits.getAll();
    const liste = [];
    for (const p of PRODUITS) {
      const trouve = existants.find((e) => e.designation === p.designation);
      const id = trouve ? trouve.id : (await a.produits.create(p)).id;
      if (!trouve) compter('produits');
      liste.push({ ...p, id: Number(id) });
    }
    return liste;
  });

  const ligne = ([index, quantite, section, description]) => {
    const p = produits[index];
    return {
      produit_id: p.id, designation: p.designation, unite: p.unite, quantite,
      prix_unitaire: p.prix_unitaire, montant: quantite * p.prix_unitaire,
      section_titre: section, description,
    };
  };

  // ---- Proformas ----
  const proformas = await etape('Proformas', async () => {
    const ids = [];
    for (const [c, objet, jours, tva, prestations, remise, cachet, lignes] of PROFORMAS) {
      const res = await a.proformas.create({
        date: ilYa(jours), client_id: clientIds[c], objet, prestations, remise,
        avec_cachet: cachet, tva_applicable: tva, lignes: lignes.map(ligne),
      });
      ids.push(res.id);
      compter('proformas');
    }
    return ids;
  });

  // ---- Factures (7 premières proformas, datées 5 jours après) ----
  const factures = await etape('Factures', async () => {
    const ids = [];
    for (let i = 0; i < 7; i++) {
      const res = await a.factures.createFromProforma(proformas[i], ilYa(PROFORMAS[i][2] - 5));
      ids.push(res.id);
      compter('factures');
    }
    return ids;
  });
  // La 4e facture (index 3) reste volontairement non payée.
  const [fLotPartiel, fLotSolde, fTvaAVerser, , fSituations, fAvoirPartiel, fAvoirTotal] = factures;

  // ---- Paiements ----
  await etape('Paiements', async () => {
    await a.factures.markPaid(fLotPartiel, ilYa(100));
    await a.factures.markPaid(fLotSolde, ilYa(90));
    await a.factures.markPaid(fTvaAVerser, ilYa(60));
  });

  // ---- Situations 95 % / 5 % (retenue de garantie) ----
  await etape('Situations', async () => {
    const s95 = await a.factureSituations.create(fSituations, 95);
    await a.factureSituations.markPaid(s95.id, ilYa(50));
    await a.factureSituations.create(fSituations, 5);
    compter('situations', 2);
  });

  // ---- Avoirs ----
  await etape('Avoirs', async () => {
    const facture = await a.factures.getById(fAvoirPartiel);
    const l = facture.lignes[0];
    await a.avoirs.create(fAvoirPartiel, {
      type: 'partiel', date: ilYa(40), motif: 'Article retourné (défaut constaté à la livraison)',
      lignes: [{ designation: l.designation, unite: l.unite, quantite: 1, prix_unitaire: l.prix_unitaire, montant: l.prix_unitaire }],
    });
    await a.avoirs.create(fAvoirTotal, { type: 'total', date: ilYa(30), motif: 'Commande annulée par le client' });
    compter('avoirs', 2);
  });

  // ---- Versements TVA à l'OTR ----
  await etape('Versements TVA', async () => {
    const lotPartiel = await a.tva.verser([fLotPartiel]);
    await a.tva.ajouterPaiement(lotPartiel.id, {
      date: ilYa(15), montant: Math.round(lotPartiel.totalDu * 0.6), quittance: 'QUIT-TEST-0451', mode: 'Virement', note: '1er acompte',
    });
    const lotSolde = await a.tva.verser([fLotSolde]);
    await a.tva.ajouterPaiement(lotSolde.id, {
      date: ilYa(10), montant: lotSolde.totalDu, quittance: 'QUIT-TEST-0502', mode: 'Chèque', note: 'Solde',
    });
    compter('versements TVA', 2);
  });

  // ---- Bordereaux ----
  await etape('Bordereaux', async () => {
    await a.bordereaux.createFromFacture(fLotPartiel);
    await a.bordereaux.createFromFacture(fLotSolde);
    // Proforma convertie en facture + bordereau en une fois
    await a.bordereaux.createFromProforma(proformas[7], true);
    compter('factures');
    // Bordereau autonome
    await a.bordereaux.create({
      client_id: clientIds[6], date: ilYa(12),
      lignes: [{ designation: 'Licence antivirus (poste)', quantite: 10 }, { designation: 'Clé USB 32 Go', quantite: 5 }],
    });
    compter('bordereaux', 4);
  });

  // ---- Appels d'offres ----
  await etape("Appels d'offres", async () => {
    const aos = [
      [1, "Fourniture d'équipements réseau pour 3 directions régionales", 'AAO N°012/MTP/DGMP', 'MINISTÈRE DES TRAVAUX PUBLICS — Direction des Marchés Publics', 'Avenue de la Présidence, BP 335, Lomé', 120, '45 jours calendaires', true, [[1, 3, '', ''], [0, 4, '', ''], [11, 3, '', '']]],
      [4, 'Acquisition de matériel de vidéosurveillance pour le siège', 'DRP N°034/EB-TG', 'ECOBANK TOGO — Direction des Achats', '20 Avenue Sylvanus Olympio, Lomé', 90, '30 jours', true, [[4, 10, '', ''], [5, 1, '', '']]],
      [5, "Câblage informatique de l'annexe de Kara", '', 'UNIVERSITÉ DE LOMÉ — Rectorat', 'Boulevard Eyadéma, Lomé', 60, '3 semaines', false, [[0, 3, '', ''], [9, 20, '', '']]],
    ];
    const ids = [];
    for (const [c, objet, ref, autorite, adresse, validite, delai, tva, lignes] of aos) {
      const res = await a.appelsOffres.create({
        date: ilYa(35), client_id: clientIds[c], objet, prestations: 0, remise: 0,
        avec_cachet: true, tva_applicable: tva, reference_externe: ref, autorite,
        autorite_adresse: adresse, validite_offre: validite, delai_execution: delai, lignes: lignes.map(ligne),
      });
      ids.push(res.id);
      compter("appels d'offres");
    }
    await a.appelsOffres.transformerEnProforma(ids[1]);
    compter('proformas');
  });

  // ---- Rapports techniques ----
  await etape('Rapports', async () => {
    const rapports = [
      ["Rapport d'installation du réseau informatique", 0, 'Lomé', 'Installation réseau siège', [
        { titre: 'Contexte', contenu: "Installation d'un réseau structuré de 45 points dans les locaux du client." },
        { titre: 'Travaux réalisés', contenu: 'Tirage de câbles Cat6, pose de goulottes, brassage et certification des liens.' },
        { titre: 'Recommandations', contenu: 'Prévoir un contrat de maintenance annuel et un onduleur pour la baie principale.' },
      ]],
      ['Rapport de maintenance vidéosurveillance', 4, 'Lomé', 'Maintenance trimestrielle CCTV', [
        { titre: 'Interventions', contenu: 'Nettoyage des caméras, vérification des enregistrements, mise à jour du NVR.' },
        { titre: 'Anomalies constatées', contenu: 'Caméra n°7 hors service (câble sectionné), remplacée sous garantie.' },
      ]],
      ["Rapport d'audit du parc informatique", 5, 'Kara', 'Audit annuel', [
        { titre: 'Inventaire', contenu: '32 postes, 2 serveurs, 5 imprimantes réseau recensés.' },
        { titre: 'Plan d\'action', contenu: 'Renouvellement progressif sur 6 mois et déploiement de licences antivirus.' },
      ]],
    ];
    for (const [titre, c, lieu, objet, sections] of rapports) {
      await a.rapports.create({ date: ilYa(20), titre, client_id: clientIds[c], lieu, objet, sections, avec_cachet: c % 2 === 0 });
      compter('rapports');
    }
  });

  // ---- Attestations de service fait ----
  await etape('Attestations', async () => {
    for (let k = 0; k < 3; k++) {
      await a.attestations.create({
        reference: `REF-TEST-${100 + k}`, date: ilYa(15 - k), lieu: 'Lomé',
        client_nom: CLIENTS[k].nom, objet: PROFORMAS[k][1],
        intro: "Nous soussignés attestons que les travaux ci-dessous ont été exécutés conformément aux règles de l'art.",
        travaux: ['Fourniture du matériel', 'Installation et configuration', 'Tests et mise en service', 'Formation des utilisateurs'],
        travaux_list_mode: k === 1 ? 'plain' : 'bullets',
        conformite: 'Les prestations ont été réalisées dans les délais et jugées conformes au cahier des charges.',
        signataire_gauche: 'Le Directeur Technique', signataire_droite: 'Le Client',
      });
      compter('attestations');
    }
  });

  // ---- Listes de choix + fiches d'intervention ----
  await etape("Fiches d'intervention", async () => {
    for (const [categorie, valeurs] of Object.entries(LISTES)) {
      for (const v of valeurs) await a.listes.add(categorie, v);
    }
    for (const f of INTERVENTIONS) {
      const services = f.details.services;
      await a.interventions.create({ ...f, client_adresse: services.join(', ') });
      compter("fiches d'intervention");
    }
    await insererExempleFicheRecap(a);
    compter("fiches d'intervention");
    compter('proformas');
  });

  return resume;
}
