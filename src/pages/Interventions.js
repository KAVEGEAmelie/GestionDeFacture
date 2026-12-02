import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Eye, Edit2, Trash2, Printer, Download, FileCheck, RotateCcw, X, ChevronUp, ChevronDown } from 'lucide-react';
import Modal from '../components/modals/Modal';
import FilterBar from '../components/Filters/FilterBar';
import PeriodFilter from '../components/Filters/PeriodFilter';
import { inDateRange, today } from '../utils/dateFilters';
import {
  generateInterventionPDF,
  generateInterventionV11PDF,
  generateInterventionRecapPDF,
  FIT_RECAP_APPRECIATION_OPTIONS,
  FIT_RECAP_RECOMMANDATIONS_DEFAUT,
  FIT_CATEGORIE_OPTIONS,
  FIT_EQUIPEMENT_OPTIONS,
  FIT_TRAVAUX_OPTIONS,
  FIT_RESULTAT_OPTIONS,
  FIT_V11_NATURE_OPTIONS,
  FIT_V11_EQUIPEMENT_OPTIONS,
  FIT_V11_TESTS_OPTIONS,
  FIT_V11_BACKUP_OPTIONS,
  FIT_V11_DONNEES_OPTIONS,
  FIT_V11_SECURITE_OPTIONS,
  FIT_V11_ETAT_FINAL_OPTIONS,
  FIT_V11_EQUIP_FINAL_OPTIONS,
  FIT_V11_ETAT_RECEPTION_OPTIONS,
} from '../utils/pdfGenerator';
import { useToast } from '../components/Toast/ToastProvider';
import { useConfirm } from '../components/ConfirmDialog/ConfirmProvider';
import { getErrorMessage } from '../utils/errors';
import { matchesWordPrefix } from '../utils/search';
import SearchableSelect from '../components/Inputs/SearchableSelect';
import TexteSuggestions, { memoriserTextesSaisis } from '../components/Inputs/TexteSuggestions';
import './Clients.css';
import './Proformas.css';
import './RapportsModal.css';

const todayISO = () => today();

const trim = (v) => String(v || '').trim();
const arr = (v) => (Array.isArray(v) ? v : []);

const buildDefaultForm = () => ({
  modele: 'simplifie', // 'simplifie' (8 sections) ou 'v11' (11 sections, fiche complète)
  date: todayISO(),
  heure_arrivee: '',
  intervenant: '',
  client_nom: '',
  services: [], // services / départements où l'intervention a eu lieu
  nom_demandeur: '',
  responsable_client: '',
  client_contact: '',
  categorie: [],
  equipements: [],
  marque_modele: '',
  num_serie: '',
  description_probleme: '',
  diagnostic: '',
  travaux_types: [],
  travaux_realises: '',
  materiels: '',
  statut_final: '',
  recommandations: '',
  fin: '',
  // Champs propres au modèle V11
  nature: [],
  accessoires: '',
  etat_reception: '',
  tests: [],
  backup_before: '',
  donnees: [],
  donnees_autres: '',
  securite: [],
  data_obs: '',
  equip_final: '',
  duree: '',
  prochaine_action: '',
  obs_client: '',
  materiels_v11: [],
  // Champs propres au modèle récapitulatif (lié à une proforma)
  proforma_id: null,
  proforma_numero: '',
  proforma_date: '',
  periode: '',
  objet: '',
  recap_lignes: [],
  appreciation: '',
  observations_globales: '',
  signataire_its_nom: '',
  signataire_its_date: '',
  signataire_client_nom: '',
  signataire_client_date: '',
});

// Ligne du tableau récapitulatif : resultat = '' (case vide), 'ok' ou 'a_verifier'
const nouvelleLigneRecap = (service = '', prestations = '') => ({
  service, prestations, controle: '', resultat: '', valid_nom: '', valid_date: '',
});

// Lignes de proforma regroupées par section : une ligne par service / équipement
const lignesRecapDepuisProforma = (lignesProforma) => {
  const groupes = [];
  (lignesProforma || []).forEach((l) => {
    const section = trim(l.section_titre);
    let groupe = groupes.find((g) => g.section === section);
    if (!groupe) {
      groupe = { section, articles: [] };
      groupes.push(groupe);
    }
    const quantite = Number(l.quantite) || 0;
    const designation = trim(l.designation);
    if (designation) groupe.articles.push(quantite > 1 ? `${designation} (quantité ${quantite})` : designation);
  });
  return groupes.map((g) => nouvelleLigneRecap(g.section, phraseArticles(g.articles)));
};

// « Antenne M5, Câble, Mât » -> « Antenne M5, Câble et Mât. »
// L'écriture des articles est conservée (marques : Windows, Canon, HP…).
const phraseArticles = (mots) => {
  if (!mots.length) return '';
  const phrase = mots.length > 1 ? `${mots.slice(0, -1).join(', ')} et ${mots[mots.length - 1]}` : mots[0];
  return /[.!?]$/.test(phrase) ? phrase : `${phrase}.`;
};

// Services sans doublon ni entrée vide, dans l'ordre de saisie.
const nettoyerServices = (services) => Array.from(new Set(arr(services).map(trim).filter(Boolean)));

const toStoredRecord = (form) => {
  const estV11 = form.modele === 'v11';
  if (form.modele === 'recap') return toStoredRecap(form);
  const services = nettoyerServices(form.services);
  const details = {
    modele: form.modele || 'simplifie',
    services,
    categorie: arr(form.categorie),
    equipements: arr(form.equipements),
    nom_demandeur: trim(form.nom_demandeur),
    responsable_client: trim(form.responsable_client),
    diagnostic: trim(form.diagnostic),
    travaux_types: arr(form.travaux_types),
    recommandations: trim(form.recommandations),
    fin: form.fin || '',
    nature: arr(form.nature),
    accessoires: trim(form.accessoires),
    etat_reception: form.etat_reception || '',
    tests: arr(form.tests),
    backup_before: form.backup_before || '',
    donnees: arr(form.donnees),
    donnees_autres: trim(form.donnees_autres),
    securite: arr(form.securite),
    data_obs: trim(form.data_obs),
    equip_final: form.equip_final || '',
    duree: trim(form.duree),
    prochaine_action: trim(form.prochaine_action),
    obs_client: trim(form.obs_client),
  };
  return {
    date: form.date,
    intervenant: trim(form.intervenant),
    heure_arrivee: trim(form.heure_arrivee),
    client_nom: trim(form.client_nom),
    // Texte lisible conservé pour la recherche et les fiches existantes ;
    // la liste exacte est dans details.services.
    client_adresse: services.join(', '),
    client_contact: trim(form.client_contact),
    marque_modele: trim(form.marque_modele),
    num_serie: trim(form.num_serie),
    description_probleme: trim(form.description_probleme),
    travaux_realises: trim(form.travaux_realises),
    materiels: estV11
      ? arr(form.materiels_v11).filter((m) => m && ['designation', 'qte', 'etat', 'ref', 'garantie'].some((k) => trim(m[k])))
      : trim(form.materiels),
    statut_final: form.statut_final || '',
    ...details,
    details,
  };
};

// Modèle récapitulatif : tout est dans `details` ; quelques champs sont
// recopiés dans les colonnes pour la liste et la recherche.
const toStoredRecap = (form) => {
  const recapLignes = arr(form.recap_lignes)
    .map((l) => ({
      service: trim(l.service),
      prestations: trim(l.prestations),
      controle: trim(l.controle),
      resultat: ['ok', 'a_verifier'].includes(l.resultat) ? l.resultat : '',
      valid_nom: trim(l.valid_nom),
      valid_date: l.valid_date || '',
    }))
    .filter((l) => l.service || l.prestations || l.controle);
  const services = nettoyerServices(recapLignes.map((l) => l.service));
  const details = {
    modele: 'recap',
    services,
    proforma_id: form.proforma_id || null,
    proforma_numero: trim(form.proforma_numero),
    proforma_date: form.proforma_date || '',
    periode: trim(form.periode),
    objet: trim(form.objet),
    recap_lignes: recapLignes,
    recommandations: String(form.recommandations || '').trim(),
    appreciation: form.appreciation || '',
    observations_globales: trim(form.observations_globales),
    signataire_its_nom: trim(form.signataire_its_nom),
    signataire_its_date: form.signataire_its_date || '',
    signataire_client_nom: trim(form.signataire_client_nom),
    signataire_client_date: form.signataire_client_date || '',
  };
  return {
    date: form.date,
    intervenant: trim(form.intervenant),
    client_nom: trim(form.client_nom),
    client_adresse: services.join(', '),
    client_contact: trim(form.client_contact),
    description_probleme: details.objet,
    statut_final: details.appreciation,
    ...details,
    details,
  };
};

const toForm = (record) => {
  const base = buildDefaultForm();
  const form = { ...base };
  Object.keys(base).forEach((key) => {
    if (record[key] !== undefined && record[key] !== null) form[key] = record[key];
  });
  form.date = record.date || todayISO();
  form.modele = ['v11', 'recap'].includes(record.modele) ? record.modele : 'simplifie';
  form.recap_lignes = arr(record.recap_lignes).map((l) => ({ ...nouvelleLigneRecap(), ...l }));
  // Fiches enregistrées avant les services multiples : un seul service,
  // stocké en texte dans client_adresse.
  form.services = Array.isArray(record.services) && record.services.length
    ? record.services
    : (trim(record.client_adresse) ? [trim(record.client_adresse)] : []);
  // materiels est soit un tableau de pièces (V11) soit un texte (simplifié)
  if (Array.isArray(record.materiels)) {
    form.materiels_v11 = record.materiels;
    form.materiels = '';
  } else {
    form.materiels = record.materiels || '';
    form.materiels_v11 = [];
  }
  return form;
};

const checkboxRowStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '4px 0',
  cursor: 'pointer',
  fontSize: 14,
};

const Interventions = () => {
  const toast = useToast();
  const confirm = useConfirm();

  const [parametres, setParametres] = useState({});
  const [clients, setClients] = useState([]);
  const [interventions, setInterventions] = useState([]);
  const [produits, setProduits] = useState([]);
  const [techniciens, setTechniciens] = useState([]);
  const [sitesServices, setSitesServices] = useState([]);
  const [demandeurs, setDemandeurs] = useState([]);
  const [responsables, setResponsables] = useState([]);
  const [proformas, setProformas] = useState([]);
  const [categorieOptions, setCategorieOptions] = useState(FIT_CATEGORIE_OPTIONS);
  const [equipementOptions, setEquipementOptions] = useState(FIT_EQUIPEMENT_OPTIONS);
  const [newCategorie, setNewCategorie] = useState('');
  const [newEquipement, setNewEquipement] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'date', direction: 'desc' });
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editingNumero, setEditingNumero] = useState('');
  const [formData, setFormData] = useState(() => buildDefaultForm());
  const initialFormRef = useRef(null);

  const sortedClients = useMemo(() => {
    return [...clients].sort((a, b) =>
      String(a.nom || '').localeCompare(String(b.nom || ''), 'fr', { sensitivity: 'base' })
    );
  }, [clients]);

  useEffect(() => {
    (async () => {
      try {
        if (!window.electronAPI?.interventions) {
          toast.error("Module fiches d'intervention indisponible : fermez complètement l'application puis relancez-la.");
          return;
        }
        const [params, clientsData, interventionsData, produitsData, techniciensData, sitesData, categoriesData, equipementsData, demandeursData, responsablesData] = await Promise.all([
          window.electronAPI.parametres.getAll(),
          window.electronAPI.clients.getAll(),
          window.electronAPI.interventions.getAll(),
          window.electronAPI.produits.getAll(),
          window.electronAPI.listes ? window.electronAPI.listes.get('technicien') : Promise.resolve([]),
          window.electronAPI.listes ? window.electronAPI.listes.get('site_service') : Promise.resolve([]),
          window.electronAPI.listes ? window.electronAPI.listes.get('intervention_categorie') : Promise.resolve([]),
          window.electronAPI.listes ? window.electronAPI.listes.get('intervention_equipement') : Promise.resolve([]),
          window.electronAPI.listes ? window.electronAPI.listes.get('demandeur') : Promise.resolve([]),
          window.electronAPI.listes ? window.electronAPI.listes.get('responsable_client') : Promise.resolve([]),
        ]);
        setParametres(params || {});
        setClients(clientsData || []);
        setInterventions(interventionsData || []);
        setProduits(produitsData || []);
        setTechniciens(techniciensData || []);
        setSitesServices(sitesData || []);
        setDemandeurs(demandeursData || []);
        setResponsables(responsablesData || []);
        setCategorieOptions((prev) => Array.from(new Set([...prev, ...(categoriesData || [])])));
        setEquipementOptions((prev) => Array.from(new Set([...prev, ...(equipementsData || [])])));
        // Proformas pour la fiche récapitulative (chargement non bloquant)
        window.electronAPI.proformas.getAll().then((data) => setProformas(data || [])).catch(() => {});
      } catch (error) {
        toast.error(getErrorMessage(error, 'Impossible de charger les données.'));
      }
    })();
  }, [toast]);

  // Textes déjà écrits dans les fiches existantes, par champ (suggestions)
  const textesExistants = useMemo(() => {
    const champs = {};
    const ajouter = (champ, v) => {
      if (typeof v === 'string' && v.trim()) (champs[champ] = champs[champ] || []).push(v);
    };
    interventions.forEach((f) => {
      ['description_probleme', 'diagnostic', 'travaux_realises', 'materiels', 'recommandations', 'data_obs',
        'obs_client', 'accessoires', 'prochaine_action', 'donnees_autres', 'observations_globales', 'periode']
        .forEach((champ) => ajouter(champ, f[champ]));
      arr(f.recap_lignes).forEach((l) => {
        ajouter('prestations', l.prestations);
        ajouter('controle', l.controle);
      });
    });
    return champs;
  }, [interventions]);

  // Zone de texte avec suggestions : `champ` = nom du champ du formulaire
  const texte = (champ, { rows = 3, placeholder, multiline = true } = {}) => (
    <TexteSuggestions
      liste={champ}
      value={formData[champ]}
      onChange={(v) => handleChange(champ, v)}
      extra={textesExistants[champ]}
      multiline={multiline}
      rows={rows}
      placeholder={placeholder}
    />
  );

  const formatDate = (value) => (value ? new Date(value).toLocaleDateString('fr-FR') : '-');

  const filteredInterventions = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return interventions.filter((f) => {
      const matchSearch =
        !term ||
        matchesWordPrefix(f.numero, term) ||
        matchesWordPrefix(f.client_nom, term) ||
        matchesWordPrefix(f.intervenant, term) ||
        matchesWordPrefix(f.client_adresse, term) ||
        matchesWordPrefix(f.interlocuteur, term);
      const matchDate = inDateRange(f.date, dateFrom, dateTo);
      return matchSearch && matchDate;
    });
  }, [interventions, searchTerm, dateFrom, dateTo]);

  const sortedFilteredInterventions = useMemo(() => {
    const items = [...filteredInterventions];
    const { key, direction } = sortConfig;
    const factor = direction === 'asc' ? 1 : -1;
    return items.sort((a, b) => {
      if (key === 'date') {
        return ((new Date(a.date).getTime() || 0) - (new Date(b.date).getTime() || 0)) * factor;
      }
      return String(a[key] || '').localeCompare(String(b[key] || ''), 'fr', { sensitivity: 'base' }) * factor;
    });
  }, [filteredInterventions, sortConfig]);

  const toggleSort = (key) => {
    setSortConfig((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: key === 'date' ? 'desc' : 'asc' }
    );
  };

  const sortMark = (key) => {
    if (sortConfig.key !== key) return ' ↕';
    return sortConfig.direction === 'asc' ? ' ↑' : ' ↓';
  };

  const activeCount = dateFrom || dateTo ? 1 : 0;

  const resetFilters = () => {
    setDateFrom('');
    setDateTo('');
  };

  const openCreateModal = () => {
    const fresh = buildDefaultForm();
    setEditingId(null);
    setEditingNumero('');
    setFormData(fresh);
    initialFormRef.current = JSON.stringify(fresh);
    setIsModalOpen(true);
  };

  const openEditModal = (item) => {
    const loaded = toForm(item);
    setEditingId(item.id);
    setEditingNumero(item.numero || '');
    setFormData(loaded);
    initialFormRef.current = JSON.stringify(loaded);
    setIsModalOpen(true);
  };

  const closeModal = async () => {
    const current = JSON.stringify(formData);
    if (initialFormRef.current !== null && current !== initialFormRef.current) {
      const ok = await confirm({
        title: 'Quitter sans enregistrer ?',
        message: 'Des modifications non enregistrées seront perdues.',
        confirmText: 'Quitter sans enregistrer',
        danger: true,
      });
      if (!ok) return;
    }
    setIsModalOpen(false);
    setEditingId(null);
    setEditingNumero('');
    initialFormRef.current = null;
  };

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleClientSelect = (clientNom) => {
    const client = clients.find((c) => c.nom === clientNom);
    setFormData((prev) => ({
      ...prev,
      client_nom: clientNom || '',
      client_contact: client ? (client.telephone || prev.client_contact) : prev.client_contact,
    }));
  };

  const toggleOption = (field, label) => {
    setFormData((prev) => {
      const list = Array.isArray(prev[field]) ? prev[field] : [];
      return {
        ...prev,
        [field]: list.includes(label) ? list.filter((l) => l !== label) : [...list, label],
      };
    });
  };

  // Ajoute un choix tapé à la volée : coché immédiatement + mémorisé pour les prochaines fiches
  const addCustomOption = async (field, categorieListe, rawValue, setOptions) => {
    const v = trim(rawValue);
    if (!v) return;
    setFormData((prev) => {
      const list = Array.isArray(prev[field]) ? prev[field] : [];
      return list.includes(v) ? prev : { ...prev, [field]: [...list, v] };
    });
    setOptions((prev) => (prev.includes(v) ? prev : [...prev, v]));
    if (window.electronAPI.listes) {
      try {
        await window.electronAPI.listes.add(categorieListe, v);
      } catch {
        // non bloquant
      }
    }
  };

  const addService = (value) => {
    const v = trim(value);
    if (!v) return;
    setFormData((prev) => {
      const services = arr(prev.services);
      return services.includes(v) ? prev : { ...prev, services: [...services, v] };
    });
  };

  const removeService = (value) => {
    setFormData((prev) => ({ ...prev, services: arr(prev.services).filter((s) => s !== value) }));
  };

  // Plusieurs services possibles pour une même intervention : chaque choix
  // s'ajoute à la liste (le champ se vide), une croix retire un service.
  const renderServices = (placeholder, noOptionsText) => {
    const choisis = arr(formData.services);
    return (
      <>
        {choisis.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
            {choisis.map((service) => (
              <span
                key={service}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '3px 6px 3px 10px',
                  borderRadius: 999,
                  background: '#e0e7ff',
                  color: '#1e3a8a',
                  fontSize: 13,
                }}
              >
                {service}
                <button
                  type="button"
                  onClick={() => removeService(service)}
                  title={`Retirer ${service}`}
                  aria-label={`Retirer ${service}`}
                  style={{ display: 'inline-flex', border: 'none', background: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}
                >
                  <X size={14} />
                </button>
              </span>
            ))}
          </div>
        )}
        <SearchableSelect
          options={sitesServices.filter((s) => !choisis.includes(s)).map((s) => ({ value: s, label: s }))}
          value=""
          onChange={(val, option) => addService(option?.label || val)}
          placeholder={choisis.length ? 'Ajouter un autre service' : placeholder}
          noOptionsText={noOptionsText}
          allowCustomValue
          commitOnBlur
        />
      </>
    );
  };

  const renderCheckGrid = (field, options) => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '0 12px' }}>
      {options.map((label) => (
        <label key={label} style={checkboxRowStyle}>
          <input
            type="checkbox"
            checked={(formData[field] || []).includes(label)}
            onChange={() => toggleOption(field, label)}
          />
          {label}
        </label>
      ))}
    </div>
  );

  // Radio décochable : recliquer sur l'option sélectionnée la vide
  const renderRadioRow = (field, options) => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 16px' }}>
      {options.map((label) => (
        <label key={label} style={checkboxRowStyle}>
          <input
            type="radio"
            checked={formData[field] === label}
            onChange={() => {}}
            onClick={() => handleChange(field, formData[field] === label ? '' : label)}
          />
          {label}
        </label>
      ))}
    </div>
  );

  // --- Gestion des pièces / matériel pour le modèle V11 (tableau structuré) ---
  const addMaterielV11 = () => {
    setFormData((prev) => ({
      ...prev,
      materiels_v11: [...(prev.materiels_v11 || []), { designation: '', qte: '', etat: '', ref: '' }],
    }));
  };

  const updateMaterielV11 = (index, key, value) => {
    setFormData((prev) => {
      const materiels_v11 = [...(prev.materiels_v11 || [])];
      materiels_v11[index] = { ...materiels_v11[index], [key]: value };
      return { ...prev, materiels_v11 };
    });
  };

  // Désignation liée aux produits : création immédiate si le produit n'existe pas
  const handlePieceDesignationV11 = async (index, value, option) => {
    const designation = option?.label || value;
    updateMaterielV11(index, 'designation', designation);
    if (option?.custom && window.electronAPI?.produits) {
      try {
        await window.electronAPI.produits.create({ designation, prix_unitaire: 0, unite: 'Unité', description: '' });
        const data = await window.electronAPI.produits.getAll();
        setProduits(data || []);
        toast.success(`Produit « ${designation} » créé et ajouté à la liste des produits.`);
      } catch (error) {
        toast.error(getErrorMessage(error, 'Impossible de créer le produit.'));
      }
    }
  };

  const removeMaterielV11 = (index) => {
    setFormData((prev) => ({
      ...prev,
      materiels_v11: (prev.materiels_v11 || []).filter((_, i) => i !== index),
    }));
  };

  // --- Fiche récapitulative ---
  const changerModele = (modele) => {
    setFormData((prev) => ({
      ...prev,
      modele,
      recommandations: modele === 'recap' && !trim(prev.recommandations)
        ? FIT_RECAP_RECOMMANDATIONS_DEFAUT
        : prev.recommandations,
    }));
  };

  const handleProformaSelect = async (proformaId) => {
    if (!proformaId) return;
    const dejaRempli = arr(formData.recap_lignes).some((l) => trim(l.prestations) || trim(l.controle));
    if (dejaRempli) {
      const ok = await confirm({
        title: 'Remplacer le tableau ?',
        message: 'Les lignes du tableau récapitulatif vont être remplacées par celles de la proforma choisie.',
        confirmText: 'Remplacer',
      });
      if (!ok) return;
    }
    try {
      const p = await window.electronAPI.proformas.getById(Number(proformaId));
      if (!p) return;
      const lignes = lignesRecapDepuisProforma(p.lignes);
      setFormData((prev) => ({
        ...prev,
        proforma_id: p.id,
        proforma_numero: p.numero || '',
        proforma_date: p.date || '',
        client_nom: p.client_nom || prev.client_nom,
        client_contact: p.client_telephone || prev.client_contact,
        objet: p.objet || prev.objet,
        recap_lignes: lignes.length ? lignes : [nouvelleLigneRecap()],
      }));
      if (lignes.length === 1 && !lignes[0].service) {
        toast.info("Cette proforma n'a pas de sections : renseignez les services ligne par ligne.");
      }
    } catch (error) {
      toast.error(getErrorMessage(error, 'Impossible de charger la proforma.'));
    }
  };

  const updateLigneRecap = (index, key, value) => {
    setFormData((prev) => {
      const recap_lignes = [...arr(prev.recap_lignes)];
      recap_lignes[index] = { ...recap_lignes[index], [key]: value };
      return { ...prev, recap_lignes };
    });
  };

  const addLigneRecap = () => {
    setFormData((prev) => ({ ...prev, recap_lignes: [...arr(prev.recap_lignes), nouvelleLigneRecap()] }));
  };

  const removeLigneRecap = (index) => {
    setFormData((prev) => ({ ...prev, recap_lignes: arr(prev.recap_lignes).filter((_, i) => i !== index) }));
  };

  const moveLigneRecap = (index, delta) => {
    setFormData((prev) => {
      const recap_lignes = [...arr(prev.recap_lignes)];
      const cible = index + delta;
      if (cible < 0 || cible >= recap_lignes.length) return prev;
      [recap_lignes[index], recap_lignes[cible]] = [recap_lignes[cible], recap_lignes[index]];
      return { ...prev, recap_lignes };
    });
  };

  const resetForm = async () => {
    const ok = await confirm({
      title: 'Réinitialiser le formulaire',
      message: 'Voulez-vous remettre le formulaire à zéro ?',
      confirmText: 'Réinitialiser',
      danger: false,
    });
    if (!ok) return;
    const fresh = buildDefaultForm();
    setFormData(fresh);
    initialFormRef.current = JSON.stringify(fresh);
  };

  const handleSave = async (e) => {
    e.preventDefault();

    const payload = toStoredRecord(formData);
    if (!payload.client_nom) {
      toast.error('Veuillez renseigner le client / entreprise.');
      return;
    }
    if (!payload.date) {
      toast.error("Veuillez renseigner la date de l'intervention.");
      return;
    }

    try {
      if (editingId) {
        await window.electronAPI.interventions.update(editingId, payload);
        toast.success('Fiche d\'intervention mise à jour.');
      } else {
        await window.electronAPI.interventions.create(payload);
        toast.success('Fiche d\'intervention créée.');
      }
      // Textes saisis mémorisés pour les suggestions (non bloquant)
      memoriserTextesSaisis();
      const updated = await window.electronAPI.interventions.getAll();
      setInterventions(updated || []);
      // Mémorise technicien et site/service pour les prochaines fiches
      if (window.electronAPI.listes) {
        if (payload.intervenant) {
          await window.electronAPI.listes.add('technicien', payload.intervenant);
          setTechniciens((prev) => (prev.includes(payload.intervenant) ? prev : [...prev, payload.intervenant].sort((a, b) => a.localeCompare(b, 'fr'))));
        }
        // Fiche récapitulative : ses lignes sont des équipements, pas des sites
        for (const service of payload.modele === 'recap' ? [] : payload.services) {
          await window.electronAPI.listes.add('site_service', service);
          setSitesServices((prev) => (prev.includes(service) ? prev : [...prev, service].sort((a, b) => a.localeCompare(b, 'fr'))));
        }
        if (payload.nom_demandeur) {
          await window.electronAPI.listes.add('demandeur', payload.nom_demandeur);
          setDemandeurs((prev) => (prev.includes(payload.nom_demandeur) ? prev : [...prev, payload.nom_demandeur].sort((a, b) => a.localeCompare(b, 'fr'))));
        }
        if (payload.responsable_client) {
          await window.electronAPI.listes.add('responsable_client', payload.responsable_client);
          setResponsables((prev) => (prev.includes(payload.responsable_client) ? prev : [...prev, payload.responsable_client].sort((a, b) => a.localeCompare(b, 'fr'))));
        }
      }
    } catch (error) {
      toast.error(getErrorMessage(error, 'Erreur lors de l\'enregistrement.'));
      return;
    }

    setIsModalOpen(false);
    setEditingId(null);
    setEditingNumero('');
    initialFormRef.current = null;
  };

  const handleDelete = async (id) => {
    const ok = await confirm({
      title: 'Supprimer la fiche',
      message: 'Êtes-vous sûr de vouloir supprimer cette fiche d\'intervention ?',
      confirmText: 'Supprimer',
      danger: true,
    });
    if (!ok) return;

    try {
      await window.electronAPI.interventions.delete(id);
      const updated = await window.electronAPI.interventions.getAll();
      setInterventions(updated || []);
      toast.success('Fiche supprimée.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Erreur lors de la suppression.'));
    }
  };

  const exportPdf = async (item, print = false, preview = false) => {
    try {
      const generer = {
        v11: generateInterventionV11PDF,
        recap: generateInterventionRecapPDF,
      }[item.modele] || generateInterventionPDF;
      const doc = await generer(item, parametres);
      if (print) {
        doc.autoPrint();
        window.open(doc.output('bloburl'), '_blank');
      } else if (preview) {
        window.open(doc.output('bloburl'), '_blank');
      } else {
        doc.save(`Fiche_Intervention_${String(item.numero || 'FIT').replace(/\//g, '-')}.pdf`);
        toast.success('PDF téléchargé.');
      }
    } catch (error) {
      toast.error(getErrorMessage(error, 'Erreur lors de la génération du PDF.'));
    }
  };

  return (
    <div className="page fade-in">
      <div className="page-header">
        <div>
          <h1>Fiches d'intervention technique</h1>
          <p className="subtitle">Remplissez et imprimez vos fiches d'intervention sur l'entête de l'entreprise.</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={18} />
            Nouvelle fiche
          </button>
        </div>
      </div>

      <div className="content-card">
        <FilterBar
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Rechercher par numéro, client, intervenant..."
          activeCount={activeCount}
          onReset={resetFilters}
        >
          <PeriodFilter
            label="Date de l'intervention"
            from={dateFrom}
            to={dateTo}
            onChange={(f, t) => {
              setDateFrom(f);
              setDateTo(t);
            }}
          />
        </FilterBar>

        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th onClick={() => toggleSort('numero')} style={{ cursor: 'pointer' }}>N°{sortMark('numero')}</th>
                <th onClick={() => toggleSort('date')} style={{ cursor: 'pointer' }}>Date{sortMark('date')}</th>
                <th onClick={() => toggleSort('client_nom')} style={{ cursor: 'pointer' }}>Client{sortMark('client_nom')}</th>
                <th onClick={() => toggleSort('intervenant')} style={{ cursor: 'pointer' }}>Intervenant(s){sortMark('intervenant')}</th>
                <th onClick={() => toggleSort('statut_final')} style={{ cursor: 'pointer' }}>Statut{sortMark('statut_final')}</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {sortedFilteredInterventions.length === 0 ? (
                <tr>
                  <td colSpan="6" className="empty-state">
                    Aucune fiche d'intervention enregistrée pour le moment.
                  </td>
                </tr>
              ) : (
                sortedFilteredInterventions.map((item) => (
                  <tr key={item.id}>
                    <td className="font-semibold">{item.numero || '-'}</td>
                    <td>{formatDate(item.date)}</td>
                    <td>{item.client_nom || '-'}</td>
                    <td>{item.intervenant || '-'}</td>
                    <td>{item.statut_final || '-'}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="action-buttons">
                        <button className="btn-icon btn-icon-primary" title="Aperçu" onClick={() => exportPdf(item, false, true)}>
                          <Eye size={15} />
                        </button>
                        <button className="btn-icon btn-icon-edit" title="Modifier" onClick={() => openEditModal(item)}>
                          <Edit2 size={15} />
                        </button>
                        <button className="btn-icon btn-icon-success" title="Imprimer" onClick={() => exportPdf(item, true)}>
                          <Printer size={15} />
                        </button>
                        <button className="btn-icon btn-icon-info" title="Exporter PDF" onClick={() => exportPdf(item, false)}>
                          <Download size={15} />
                        </button>
                        <button className="btn-icon btn-icon-danger" title="Supprimer" onClick={() => handleDelete(item.id)}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingId ? `Modifier la fiche ${editingNumero}` : "Nouvelle fiche d'intervention technique"}
        size="xlarge"
      >
        <form className="form rapports-form" onSubmit={handleSave}>
          <section className="form-section">
            <span className="form-section__eyebrow">Informations générales</span>
            {!editingId && (
              <div className="form-group" style={{ marginBottom: 10 }}>
                <label>Modèle de fiche</label>
                <div style={{ display: 'flex', gap: 16 }}>
                  <label style={checkboxRowStyle}>
                    <input
                      type="radio"
                      checked={formData.modele === 'simplifie'}
                      onChange={() => changerModele('simplifie')}
                    />
                    Simplifiée (8 sections)
                  </label>
                  <label style={checkboxRowStyle}>
                    <input
                      type="radio"
                      checked={formData.modele === 'v11'}
                      onChange={() => changerModele('v11')}
                    />
                    Complète V11 (11 sections)
                  </label>
                  <label style={checkboxRowStyle}>
                    <input
                      type="radio"
                      checked={formData.modele === 'recap'}
                      onChange={() => changerModele('recap')}
                    />
                    Récapitulative (liée à une proforma)
                  </label>
                </div>
              </div>
            )}
            <div className="form-row" style={{ gridTemplateColumns: '1fr 1fr 0.7fr 1.6fr' }}>
              <div className="form-group">
                <label>N° Intervention</label>
                <input type="text" value={editingNumero || 'Généré automatiquement'} readOnly />
              </div>
              <div className="form-group">
                <label>{formData.modele === 'recap' ? 'Date de la fiche *' : 'Date intervention *'}</label>
                <input type="date" value={formData.date} onChange={(e) => handleChange('date', e.target.value)} />
              </div>
              {formData.modele !== 'recap' ? (
                <div className="form-group">
                  <label>Heure</label>
                  <input type="time" value={formData.heure_arrivee} onChange={(e) => handleChange('heure_arrivee', e.target.value)} />
                </div>
              ) : <div />}
              <div className="form-group">
                <label>Technicien(s)</label>
                <SearchableSelect
                  options={techniciens.map((t) => ({ value: t, label: t }))}
                  value={formData.intervenant}
                  onChange={(val, option) => handleChange('intervenant', option?.label || val)}
                  placeholder="Choisir ou saisir un technicien"
                  noOptionsText="Aucun technicien — tapez le nom puis Entrée"
                  allowCustomValue
                  commitOnBlur
                />
              </div>
            </div>
          </section>

          {formData.modele === 'simplifie' && (
            <>
          <section className="form-section">
            <span className="form-section__eyebrow">1. Client / Service</span>
            <div className="form-row">
              <div className="form-group">
                <label>Client / Structure *</label>
                <SearchableSelect
                  options={sortedClients.map((client) => ({ value: client.nom, label: client.nom }))}
                  value={formData.client_nom}
                  onChange={(clientNom, option) => handleClientSelect(option?.label || clientNom)}
                  placeholder="Rechercher un client"
                  noOptionsText="Aucun client correspondant"
                />
              </div>
              <div className="form-group">
                <label>Service(s) / Département(s)</label>
                {renderServices('Choisir ou saisir un service / département', 'Aucun service — tapez-le puis Entrée')}
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Nom du demandeur</label>
                <SearchableSelect
                  options={demandeurs.map((d) => ({ value: d, label: d }))}
                  value={formData.nom_demandeur}
                  onChange={(val, option) => handleChange('nom_demandeur', option?.label || val)}
                  placeholder="Choisir ou saisir le demandeur"
                  noOptionsText="Nouveau nom — tapez-le puis Entrée"
                  allowCustomValue
                  commitOnBlur
                />
              </div>
              <div className="form-group">
                <label>Tél.</label>
                <input type="text" value={formData.client_contact} onChange={(e) => handleChange('client_contact', e.target.value)} placeholder="Ex : +228 90 00 00 00" />
              </div>
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">2. Équipement concerné</span>
            <div className="form-group">
              <label>Catégorie(s)</label>
              {renderCheckGrid('categorie', categorieOptions)}
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                <input
                  type="text"
                  value={newCategorie}
                  onChange={(e) => setNewCategorie(e.target.value)}
                  placeholder="Autre catégorie : tapez puis Entrée"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomOption('categorie', 'intervention_categorie', newCategorie, setCategorieOptions);
                      setNewCategorie('');
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    addCustomOption('categorie', 'intervention_categorie', newCategorie, setCategorieOptions);
                    setNewCategorie('');
                  }}
                >
                  <Plus size={14} />
                  Ajouter
                </button>
              </div>
            </div>
            <div className="form-group">
              <label>Équipement(s)</label>
              {renderCheckGrid('equipements', equipementOptions)}
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                <input
                  type="text"
                  value={newEquipement}
                  onChange={(e) => setNewEquipement(e.target.value)}
                  placeholder="Autre équipement : tapez puis Entrée"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomOption('equipements', 'intervention_equipement', newEquipement, setEquipementOptions);
                      setNewEquipement('');
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    addCustomOption('equipements', 'intervention_equipement', newEquipement, setEquipementOptions);
                    setNewEquipement('');
                  }}
                >
                  <Plus size={14} />
                  Ajouter
                </button>
              </div>
            </div>
            <div className="form-row" style={{ marginTop: 10 }}>
              <div className="form-group">
                <label>Marque / Modèle</label>
                <input type="text" value={formData.marque_modele} onChange={(e) => handleChange('marque_modele', e.target.value)} />
              </div>
              <div className="form-group">
                <label>N° série / Adresse IP</label>
                <input type="text" value={formData.num_serie} onChange={(e) => handleChange('num_serie', e.target.value)} />
              </div>
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">3. Panne / demande</span>
            <div className="form-group">
              {texte('description_probleme', { placeholder: 'Décrivez la panne ou la demande...' })}
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">4. Diagnostic</span>
            <div className="form-group">
              {texte('diagnostic', { placeholder: 'Constat technique...' })}
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">5. Travaux effectués</span>
            {renderCheckGrid('travaux_types', FIT_TRAVAUX_OPTIONS)}
            <div className="form-group" style={{ marginTop: 10 }}>
              <label>Détails</label>
              {texte('travaux_realises', { placeholder: 'Décrivez les travaux effectués...' })}
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">6. Pièces / matériel utilisé</span>
            <div className="form-group">
              {texte('materiels', { placeholder: 'Pièces, consommables ou matériel utilisés / remplacés...' })}
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">7. Résultat de l'intervention</span>
            <div className="form-group">
              {renderRadioRow('statut_final', FIT_RESULTAT_OPTIONS)}
            </div>
            <div className="form-group">
              <label>Recommandation(s) / Observation(s)</label>
              {texte('recommandations')}
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">8. Validation</span>
            <div className="form-row">
              <div className="form-group">
                <label>Client / Responsable (signataire)</label>
                <SearchableSelect
                  options={responsables.map((r) => ({ value: r, label: r }))}
                  value={formData.responsable_client}
                  onChange={(val, option) => handleChange('responsable_client', option?.label || val)}
                  placeholder="Choisir ou saisir le responsable"
                  noOptionsText="Nouveau nom — tapez-le puis Entrée"
                  allowCustomValue
                  commitOnBlur
                />
              </div>
              <div className="form-group">
                <label>Date de clôture</label>
                <input type="date" value={formData.fin} onChange={(e) => handleChange('fin', e.target.value)} />
              </div>
            </div>
          </section>
            </>
          )}

          {formData.modele === 'v11' && (
            <>
          <section className="form-section">
            <span className="form-section__eyebrow">1. Client / Service</span>
            <div className="form-row">
              <div className="form-group">
                <label>Client / Structure *</label>
                <SearchableSelect
                  options={sortedClients.map((client) => ({ value: client.nom, label: client.nom }))}
                  value={formData.client_nom}
                  onChange={(clientNom, option) => handleClientSelect(option?.label || clientNom)}
                  placeholder="Rechercher un client"
                  noOptionsText="Aucun client correspondant"
                />
              </div>
              <div className="form-group">
                <label>Site(s) / Service(s)</label>
                {renderServices('Choisir ou saisir un site / service', 'Aucun site — tapez-le puis Entrée')}
              </div>
              <div className="form-group">
                <label>Contact client</label>
                <input type="text" value={formData.client_contact} onChange={(e) => handleChange('client_contact', e.target.value)} placeholder="Ex : +228 90 00 00 00 / client@mail.com" />
              </div>
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">1. Nature de la demande</span>
            {renderCheckGrid('nature', FIT_V11_NATURE_OPTIONS)}
            <div className="form-group" style={{ marginTop: 10 }}>
              <label>Description de la demande / problème signalé</label>
              {texte('description_probleme', { placeholder: 'Décrivez la demande ou le problème signalé...' })}
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">2. Équipement(s) / système(s) concerné(s)</span>
            {renderCheckGrid('equipements', FIT_V11_EQUIPEMENT_OPTIONS)}
            <div className="form-row" style={{ marginTop: 10 }}>
              <div className="form-group">
                <label>Marque / Modèle</label>
                <input type="text" value={formData.marque_modele} onChange={(e) => handleChange('marque_modele', e.target.value)} />
              </div>
              <div className="form-group">
                <label>N° série / Inventaire</label>
                <input type="text" value={formData.num_serie} onChange={(e) => handleChange('num_serie', e.target.value)} />
              </div>
              <div className="form-group">
                <label>Accessoire(s) reçu(s)</label>
                {texte('accessoires', { multiline: false, placeholder: "Ex : câble d'alimentation, sacoche..." })}
              </div>
            </div>
            <div className="form-group">
              <label>État réception</label>
              {renderRadioRow('etat_reception', FIT_V11_ETAT_RECEPTION_OPTIONS)}
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">3. Diagnostic / constat technique</span>
            <div className="form-group">
              {texte('diagnostic', { rows: 4, placeholder: 'Constat technique détaillé... Les paragraphes seront respectés sur le PDF.' })}
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">4. Travaux effectués</span>
            <div className="form-group">
              {texte('travaux_realises', { rows: 4, placeholder: 'Décrivez les travaux effectués...' })}
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">5. Pièces / consommables / matériel utilisés ou remplacés</span>
            {(formData.materiels_v11 || []).map((m, index) => (
              <div className="form-row" key={index} style={{ alignItems: 'flex-end' }}>
                <div className="form-group" style={{ flex: 3 }}>
                  <label>Désignation</label>
                  <SearchableSelect
                    options={produits.map((p) => ({ value: p.designation, label: p.designation }))}
                    value={m.designation || ''}
                    onChange={(val, option) => handlePieceDesignationV11(index, val, option)}
                    placeholder="Rechercher un produit existant"
                    noOptionsText="Aucun produit — tapez la désignation puis Entrée pour le créer"
                    allowCustomValue
                  />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Qté</label>
                  <input type="number" min="0" step="1" value={m.qte || ''} onChange={(e) => updateMaterielV11(index, 'qte', e.target.value)} />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>État</label>
                  <select value={m.etat || ''} onChange={(e) => updateMaterielV11(index, 'etat', e.target.value)}>
                    <option value="">—</option>
                    <option value="Neuf">Neuf</option>
                    <option value="Réutilisé">Réutilisé</option>
                    <option value="Occasion">Occasion</option>
                  </select>
                </div>
                <div className="form-group" style={{ flex: 2 }}>
                  <label>Observation / Référence</label>
                  <input type="text" value={m.ref || ''} onChange={(e) => updateMaterielV11(index, 'ref', e.target.value)} />
                </div>
                <button
                  type="button"
                  className="btn-icon btn-icon-danger"
                  title="Retirer la ligne"
                  style={{ marginBottom: 8 }}
                  onClick={() => removeMaterielV11(index)}
                >
                  <X size={15} />
                </button>
              </div>
            ))}
            <button type="button" className="btn btn-secondary" onClick={addMaterielV11}>
              <Plus size={16} />
              Ajouter une pièce / un matériel
            </button>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">6. Contrôles et tests après intervention</span>
            {renderCheckGrid('tests', FIT_V11_TESTS_OPTIONS)}
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">7. Données, sauvegarde et sécurité</span>
            <div className="form-group">
              <label>Sauvegarde avant intervention</label>
              {renderRadioRow('backup_before', FIT_V11_BACKUP_OPTIONS)}
            </div>
            <div className="form-group">
              <label>Données concernées</label>
              {renderCheckGrid('donnees', FIT_V11_DONNEES_OPTIONS)}
              <div style={{ marginTop: 6 }}>
                {texte('donnees_autres', { multiline: false, placeholder: 'Autres données : préciser...' })}
              </div>
            </div>
            <div className="form-group">
              <label>Sécurité</label>
              {renderCheckGrid('securite', FIT_V11_SECURITE_OPTIONS)}
            </div>
            <div className="form-group">
              <label>Observation sur les données / la sécurité</label>
              {texte('data_obs')}
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">8. État final de l'intervention</span>
            <div className="form-group">
              <label>Statut final</label>
              {renderRadioRow('statut_final', FIT_V11_ETAT_FINAL_OPTIONS)}
            </div>
            <div className="form-group">
              <label>Équipement(s)</label>
              {renderRadioRow('equip_final', FIT_V11_EQUIP_FINAL_OPTIONS)}
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Fin de l'intervention</label>
                <input type="date" value={formData.fin} onChange={(e) => handleChange('fin', e.target.value)} />
              </div>
              <div className="form-group">
                <label>Durée</label>
                <SearchableSelect
                  options={['30 min', '45 min', '1h', '1h30', '2h', '2h30', '3h', '4h', 'Demi-journée', 'Journée complète', '2 jours', '3 jours', '1 semaine'].map((d) => ({ value: d, label: d }))}
                  value={formData.duree}
                  onChange={(val, option) => handleChange('duree', option?.label || val)}
                  placeholder="Choisir ou saisir une durée"
                  noOptionsText="Tapez la durée puis Entrée"
                  allowCustomValue
                />
              </div>
              <div className="form-group">
                <label>Prochaine action</label>
                {texte('prochaine_action', { multiline: false, placeholder: 'Ex : retour avec la pièce commandée' })}
              </div>
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">9. Recommandations / travaux complémentaires</span>
            <div className="form-group">
              {texte('recommandations', { placeholder: 'Recommandations, travaux à prévoir...' })}
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">10. Validation du client / utilisateur</span>
            <div className="form-group">
              <label>Observation du client</label>
              {texte('obs_client')}
            </div>
          </section>
            </>
          )}

          {formData.modele === 'recap' && (
            <>
          <section className="form-section">
            <span className="form-section__eyebrow">En-tête de la fiche</span>
            <div className="form-group">
              <label>Proforma de référence</label>
              <SearchableSelect
                options={proformas.map((p) => ({
                  value: String(p.id),
                  label: `${p.numero} — ${p.client_nom || 'Sans client'} — ${p.objet || ''}`,
                }))}
                value={formData.proforma_id ? String(formData.proforma_id) : ''}
                onChange={(val) => handleProformaSelect(val)}
                placeholder="Choisir la proforma : client, objet et tableau se remplissent automatiquement"
                noOptionsText="Aucune proforma"
              />
              {formData.proforma_numero && (
                <small style={{ color: '#6b7280' }}>
                  Référence imprimée : Proforma n° {formData.proforma_numero}
                  {formData.proforma_date ? ` du ${new Date(formData.proforma_date).toLocaleDateString('fr-FR')}` : ''}
                </small>
              )}
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Client / Structure *</label>
                <SearchableSelect
                  options={sortedClients.map((client) => ({ value: client.nom, label: client.nom }))}
                  value={formData.client_nom}
                  onChange={(clientNom, option) => handleClientSelect(option?.label || clientNom)}
                  placeholder="Rechercher un client"
                  noOptionsText="Aucun client correspondant"
                />
              </div>
              <div className="form-group">
                <label>Date(s) d'intervention</label>
                {texte('periode', { multiline: false, placeholder: 'Ex : entre janvier et octobre 2026 (vide = à remplir à la main)' })}
              </div>
            </div>
            <div className="form-group">
              <label>Objet</label>
              {/* Même mémoire que l'objet des proformas, rapports, attestations… */}
              <TexteSuggestions
                liste="objet"
                value={formData.objet}
                onChange={(v) => handleChange('objet', v)}
                extra={proformas.map((p) => p.objet)}
              />
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">1. Récapitulatif des prestations et contrôles</span>
            <p style={{ color: '#6b7280', fontSize: 13, marginTop: 0 }}>
              Une ligne par service / équipement. Le résultat et la validation sont facultatifs :
              laissés vides, ils s'impriment en cases et lignes à remplir à la main.
            </p>
            {arr(formData.recap_lignes).map((l, index) => (
              <div
                key={index}
                style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: '10px 12px', marginBottom: 10 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <strong style={{ color: '#1e3a8a' }}>Ligne {String(index + 1).padStart(2, '0')}</strong>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button type="button" className="btn-icon" title="Monter" disabled={index === 0} onClick={() => moveLigneRecap(index, -1)}>
                      <ChevronUp size={15} />
                    </button>
                    <button type="button" className="btn-icon" title="Descendre" disabled={index === formData.recap_lignes.length - 1} onClick={() => moveLigneRecap(index, 1)}>
                      <ChevronDown size={15} />
                    </button>
                    <button type="button" className="btn-icon btn-icon-danger" title="Retirer la ligne" onClick={() => removeLigneRecap(index)}>
                      <X size={15} />
                    </button>
                  </div>
                </div>
                <div className="form-row" style={{ gridTemplateColumns: '1fr 2fr 1fr' }}>
                  <div className="form-group">
                    <label>Service(s) / équipement(s)</label>
                    <input type="text" value={l.service} onChange={(e) => updateLigneRecap(index, 'service', e.target.value)} placeholder="Ex : Maison du Directeur – Wi-Fi" />
                  </div>
                  <div className="form-group">
                    <label>Prestation(s) selon proforma</label>
                    <TexteSuggestions
                      liste="prestations"
                      multiline
                      rows={2}
                      value={l.prestations}
                      onChange={(v) => updateLigneRecap(index, 'prestations', v)}
                      extra={textesExistants.prestations}
                    />
                  </div>
                  <div className="form-group">
                    <label>Contrôle(s)</label>
                    <TexteSuggestions
                      liste="controle"
                      value={l.controle}
                      onChange={(v) => updateLigneRecap(index, 'controle', v)}
                      extra={textesExistants.controle}
                      placeholder="Ex : Liaison et accès Wi-Fi"
                    />
                  </div>
                </div>
                <div className="form-row" style={{ gridTemplateColumns: '1.3fr 1fr 0.8fr', alignItems: 'end' }}>
                  <div className="form-group">
                    <label>Résultat</label>
                    <div style={{ display: 'flex', gap: 16 }}>
                      {[['ok', 'OK'], ['a_verifier', 'À vérifier']].map(([code, libelle]) => (
                        <label key={code} style={checkboxRowStyle}>
                          <input
                            type="radio"
                            checked={l.resultat === code}
                            onChange={() => {}}
                            onClick={() => updateLigneRecap(index, 'resultat', l.resultat === code ? '' : code)}
                          />
                          {libelle}
                        </label>
                      ))}
                      {!l.resultat && <span style={{ color: '#9ca3af', fontSize: 13, alignSelf: 'center' }}>à cocher à la main</span>}
                    </div>
                  </div>
                  <div className="form-group">
                    <label>Validé par (nom et prénom(s))</label>
                    <input type="text" value={l.valid_nom} onChange={(e) => updateLigneRecap(index, 'valid_nom', e.target.value)} placeholder="Vide = à remplir à la main" />
                  </div>
                  <div className="form-group">
                    <label>Date de validation</label>
                    <input type="date" value={l.valid_date} onChange={(e) => updateLigneRecap(index, 'valid_date', e.target.value)} />
                  </div>
                </div>
              </div>
            ))}
            <button type="button" className="btn btn-secondary" onClick={addLigneRecap}>
              <Plus size={16} />
              Ajouter une ligne
            </button>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">2. Observations et recommandations</span>
            <div className="form-group">
              {texte('recommandations', {
                rows: 7,
                placeholder: 'Une recommandation par ligne ; commencez la ligne par « • » ou « - » pour une puce.',
              })}
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">3.2. Validation technique globale</span>
            <div className="form-group">
              <label>Appréciation générale</label>
              {renderRadioRow('appreciation', FIT_RECAP_APPRECIATION_OPTIONS)}
            </div>
            <div className="form-group">
              <label>Observations éventuelles</label>
              {texte('observations_globales', { rows: 2, placeholder: 'Vide = lignes à remplir à la main' })}
            </div>
          </section>

          <section className="form-section">
            <span className="form-section__eyebrow">4. Visa et signatures</span>
            <div className="form-row">
              <div className="form-group">
                <label>Pour {parametres.entreprise_nom || 'In-Tel Services'} — Nom</label>
                <input type="text" value={formData.signataire_its_nom} onChange={(e) => handleChange('signataire_its_nom', e.target.value)} placeholder="Directeur / Responsable de l'intervention" />
              </div>
              <div className="form-group">
                <label>Date</label>
                <input type="date" value={formData.signataire_its_date} onChange={(e) => handleChange('signataire_its_date', e.target.value)} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Pour le client — Nom</label>
                <input type="text" value={formData.signataire_client_nom} onChange={(e) => handleChange('signataire_client_nom', e.target.value)} placeholder="Responsable technique" />
              </div>
              <div className="form-group">
                <label>Date</label>
                <input type="date" value={formData.signataire_client_date} onChange={(e) => handleChange('signataire_client_date', e.target.value)} />
              </div>
            </div>
          </section>
            </>
          )}

          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={closeModal}>
              Annuler
            </button>
            <button type="button" className="btn btn-secondary" onClick={resetForm}>
              <RotateCcw size={18} />
              Réinitialiser
            </button>
            <button
              type="button"
              className="btn btn-success"
              onClick={() => exportPdf({ ...toStoredRecord(formData), numero: editingNumero }, true)}
            >
              <Printer size={18} />
              Imprimer
            </button>
            <button type="submit" className="btn btn-primary">
              <FileCheck size={18} />
              {editingId ? 'Enregistrer' : 'Créer la fiche'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default Interventions;
