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
  servicesRecapDeLaFiche,
  periodeInterventionTexte,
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
import useServicesUtilises from '../hooks/useServicesUtilises';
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
  periode: '', // ancien texte libre (fiches d'avant les dates Du / Au)
  periode_debut: '',
  periode_fin: '',
  objet: '',
  recap_services: [],
  appreciation: '',
  observations_globales: '',
  signataire_its_nom: '',
  signataire_its_date: '',
  signataire_client_nom: '',
  signataire_client_date: '',
});

// Fiche récapitulative : un service (ou équipement) regroupe une ou plusieurs
// actions. Tout est facultatif sauf ce qu'on choisit de remplir.
// resultat = '' (case vide à cocher à la main), 'ok' ou 'a_verifier'.
const nouvelleActionRecap = (action = '') => ({
  action, controle: '', resultat: '', date: '', technicien: '', pieces: '',
});
const nouveauServiceRecap = (service = '', actions = [nouvelleActionRecap()]) => ({
  service, a_valider: true, valid_nom: '', valid_date: '', actions,
});

// Proforma -> services : une section = un service, une ligne = une action
const servicesRecapDepuisProforma = (lignesProforma) => {
  const groupes = [];
  (lignesProforma || []).forEach((l) => {
    const section = trim(l.section_titre);
    let groupe = groupes.find((g) => g.service === section);
    if (!groupe) {
      groupe = nouveauServiceRecap(section, []);
      groupes.push(groupe);
    }
    const quantite = Number(l.quantite) || 0;
    const designation = trim(l.designation);
    if (designation) {
      groupe.actions.push(nouvelleActionRecap(quantite > 1 ? `${designation} (quantité ${quantite})` : designation));
    }
  });
  groupes.forEach((g) => { if (!g.actions.length) g.actions.push(nouvelleActionRecap()); });
  return groupes;
};

// Blocs service -> actions à enregistrer : actions vides retirées, et un
// service sans nom ni action remplie aussi.
const nettoyerServicesRecap = (liste) => servicesRecapDeLaFiche({ recap_services: liste })
  .map((svc) => ({
    ...svc,
    actions: svc.actions.filter((a) => a.action || a.controle || a.date || a.technicien || a.pieces || a.resultat),
  }))
  .filter((svc) => svc.service || svc.actions.length);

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
    // Détail facultatif par service / équipement (même format que la fiche récapitulative)
    recap_services: nettoyerServicesRecap(form.recap_services),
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
  const recapServices = nettoyerServicesRecap(form.recap_services);
  const services = nettoyerServices(recapServices.map((s) => s.service));
  const details = {
    modele: 'recap',
    services,
    proforma_id: form.proforma_id || null,
    proforma_numero: trim(form.proforma_numero),
    proforma_date: form.proforma_date || '',
    periode: trim(form.periode),
    periode_debut: form.periode_debut || '',
    periode_fin: form.periode_fin || '',
    objet: trim(form.objet),
    recap_services: recapServices,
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
  // Anciennes fiches (une ligne par service) converties en services à une action
  form.recap_services = servicesRecapDeLaFiche(record).map((svc) => ({
    ...svc,
    actions: svc.actions.length ? svc.actions : [nouvelleActionRecap()],
  }));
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
      servicesRecapDeLaFiche(f).forEach((svc) => {
        ajouter('recap_service', svc.service);
        svc.actions.forEach((a) => {
          ajouter('prestations', a.action);
          ajouter('controle', a.controle);
          ajouter('pieces', a.pieces);
        });
      });
    });
    return champs;
  }, [interventions]);

  // Services : ceux des fiches + ceux des proformas et factures (titres de section)
  const servicesUtilises = useServicesUtilises();
  const servicesSuggeres = useMemo(
    () => [...(textesExistants.recap_service || []), ...servicesUtilises],
    [textesExistants, servicesUtilises]
  );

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
    const dejaRempli = arr(formData.recap_services).some((svc) =>
      arr(svc.actions).some((a) => trim(a.action) || trim(a.controle)));
    if (dejaRempli) {
      const ok = await confirm({
        title: 'Remplacer le tableau ?',
        message: 'Les services et actions du tableau récapitulatif vont être remplacés par ceux de la proforma choisie.',
        confirmText: 'Remplacer',
      });
      if (!ok) return;
    }
    try {
      const p = await window.electronAPI.proformas.getById(Number(proformaId));
      if (!p) return;
      const services = servicesRecapDepuisProforma(p.lignes);
      setFormData((prev) => ({
        ...prev,
        proforma_id: p.id,
        proforma_numero: p.numero || '',
        proforma_date: p.date || '',
        client_nom: p.client_nom || prev.client_nom,
        client_contact: p.client_telephone || prev.client_contact,
        objet: p.objet || prev.objet,
        recap_services: services.length ? services : [nouveauServiceRecap()],
      }));
      if (services.length === 1 && !services[0].service) {
        toast.info("Cette proforma n'a pas de services / lots : ses lignes sont regroupées dans un seul service, à nommer ou à répartir. Astuce : dans la proforma, « Ajouter un service / lot » prépare ce regroupement.");
      }
    } catch (error) {
      toast.error(getErrorMessage(error, 'Impossible de charger la proforma.'));
    }
  };

  // Mise à jour immuable d'un service (index s) ou d'une de ses actions (index a)
  const majServices = (fn) => setFormData((prev) => ({ ...prev, recap_services: fn(arr(prev.recap_services)) }));
  const deplacer = (liste, index, delta) => {
    const cible = index + delta;
    if (cible < 0 || cible >= liste.length) return liste;
    const copie = [...liste];
    [copie[index], copie[cible]] = [copie[cible], copie[index]];
    return copie;
  };

  const updateServiceRecap = (s, key, value) =>
    majServices((liste) => liste.map((svc, i) => (i === s ? { ...svc, [key]: value } : svc)));
  const addServiceRecap = () => majServices((liste) => [...liste, nouveauServiceRecap()]);
  const removeServiceRecap = (s) => majServices((liste) => liste.filter((_, i) => i !== s));
  const moveServiceRecap = (s, delta) => majServices((liste) => deplacer(liste, s, delta));

  const majActions = (s, fn) =>
    majServices((liste) => liste.map((svc, i) => (i === s ? { ...svc, actions: fn(arr(svc.actions)) } : svc)));
  const updateActionRecap = (s, a, key, value) =>
    majActions(s, (actions) => actions.map((act, j) => (j === a ? { ...act, [key]: value } : act)));
  const addActionRecap = (s) => majActions(s, (actions) => [...actions, nouvelleActionRecap()]);
  // Un service garde toujours au moins une action (vide)
  const removeActionRecap = (s, a) =>
    majActions(s, (actions) => (actions.length > 1 ? actions.filter((_, j) => j !== a) : [nouvelleActionRecap()]));
  const moveActionRecap = (s, a, delta) => majActions(s, (actions) => deplacer(actions, a, delta));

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
        // Technicien de l'en-tête + ceux saisis sur les actions (fiche récapitulative)
        const nomsTechniciens = new Set([payload.intervenant,
          ...arr(payload.recap_services).flatMap((svc) => arr(svc.actions).map((a) => a.technicien))]
          .map(trim).filter(Boolean));
        for (const nom of nomsTechniciens) {
          await window.electronAPI.listes.add('technicien', nom);
          setTechniciens((prev) => (prev.includes(nom) ? prev : [...prev, nom].sort((a, b) => a.localeCompare(b, 'fr'))));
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

  // Fiches simplifiée et V11 : détail facultatif par service. Tant qu'il est
  // vide, un simple bouton ; il démarre avec un bloc par service déjà choisi.
  const demarrerDetailParService = () => {
    const choisis = nettoyerServices(formData.services);
    setFormData((prev) => ({
      ...prev,
      recap_services: choisis.length ? choisis.map((nom) => nouveauServiceRecap(nom)) : [nouveauServiceRecap()],
    }));
  };

  const renderDetailParService = () => (
    <section className="form-section">
      <span className="form-section__eyebrow">Détail par service / équipement (facultatif)</span>
      {arr(formData.recap_services).length === 0 ? (
        <>
          <p style={{ color: '#6b7280', fontSize: 13, marginTop: 0 }}>
            Utile quand plusieurs actions ont été faites sur un ou plusieurs services : une action par ligne,
            avec son contrôle et son résultat. Rien n'est imprimé tant que ce détail est vide.
          </p>
          <button type="button" className="btn btn-secondary" onClick={demarrerDetailParService}>
            <Plus size={16} />
            Détailler par service / équipement
          </button>
        </>
      ) : renderBlocsServices()}
    </section>
  );

  // Blocs « service / équipement -> actions » : fiche récapitulative et
  // « Détail par service » (facultatif) des fiches simplifiée et V11
  const renderBlocsServices = () => (
    <>
      {arr(formData.recap_services).map((svc, s) => (
        <div
          key={s}
          style={{ border: '1px solid #c7d2fe', borderRadius: 10, padding: '12px 14px', marginBottom: 14, background: '#fafbff' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <strong style={{ color: '#1e3a8a' }}>
              Service {String(s + 1).padStart(2, '0')}
              <span style={{ color: '#6b7280', fontWeight: 400, marginLeft: 8 }}>
                {arr(svc.actions).length} action{arr(svc.actions).length > 1 ? 's' : ''}
              </span>
            </strong>
            <div style={{ display: 'flex', gap: 4 }}>
              <button type="button" className="btn-icon" title="Monter le service" disabled={s === 0} onClick={() => moveServiceRecap(s, -1)}>
                <ChevronUp size={15} />
              </button>
              <button type="button" className="btn-icon" title="Descendre le service" disabled={s === formData.recap_services.length - 1} onClick={() => moveServiceRecap(s, 1)}>
                <ChevronDown size={15} />
              </button>
              <button type="button" className="btn-icon btn-icon-danger" title="Retirer le service et ses actions" onClick={() => removeServiceRecap(s)}>
                <X size={15} />
              </button>
            </div>
          </div>

          {/* La validation (responsable, date) se renseigne dans la partie 3.1 */}
          <div className="form-group">
            <label>Service(s) / équipement(s)</label>
            <TexteSuggestions
              liste="recap_service"
              value={svc.service}
              onChange={(v) => updateServiceRecap(s, 'service', v)}
              extra={servicesSuggeres}
              placeholder="Ex : Caisse principale – PC"
            />
          </div>

          {arr(svc.actions).map((a, j) => (
            <div
              key={j}
              style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: '8px 10px', marginBottom: 8, background: '#fff' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#374151' }}>Action {j + 1}</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button type="button" className="btn-icon" title="Monter l'action" disabled={j === 0} onClick={() => moveActionRecap(s, j, -1)}>
                    <ChevronUp size={14} />
                  </button>
                  <button type="button" className="btn-icon" title="Descendre l'action" disabled={j === svc.actions.length - 1} onClick={() => moveActionRecap(s, j, 1)}>
                    <ChevronDown size={14} />
                  </button>
                  <button type="button" className="btn-icon btn-icon-danger" title="Retirer l'action" onClick={() => removeActionRecap(s, j)}>
                    <X size={14} />
                  </button>
                </div>
              </div>
              <div className="form-row" style={{ gridTemplateColumns: '2fr 1.2fr 1fr', alignItems: 'start' }}>
                <div className="form-group">
                  <label>Action réalisée</label>
                  <TexteSuggestions
                    liste="prestations"
                    multiline
                    rows={2}
                    value={a.action}
                    onChange={(v) => updateActionRecap(s, j, 'action', v)}
                    extra={textesExistants.prestations}
                    placeholder="Ex : Remplacement du disque dur 500 Go"
                  />
                </div>
                <div className="form-group">
                  <label>Contrôle</label>
                  <TexteSuggestions
                    liste="controle"
                    value={a.controle}
                    onChange={(v) => updateActionRecap(s, j, 'controle', v)}
                    extra={textesExistants.controle}
                    placeholder="Ex : Démarrage"
                  />
                </div>
                <div className="form-group">
                  <label>Résultat</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 14px' }}>
                    {[['ok', 'OK'], ['a_verifier', 'À vérifier']].map(([code, libelle]) => (
                      <label key={code} style={checkboxRowStyle}>
                        <input
                          type="radio"
                          checked={a.resultat === code}
                          onChange={() => {}}
                          onClick={() => updateActionRecap(s, j, 'resultat', a.resultat === code ? '' : code)}
                        />
                        {libelle}
                      </label>
                    ))}
                  </div>
                  {!a.resultat && <small style={{ color: '#9ca3af' }}>vide = à cocher à la main</small>}
                </div>
              </div>
              <div className="form-row" style={{ gridTemplateColumns: '0.8fr 1.2fr 2fr' }}>
                <div className="form-group">
                  <label>Date <small style={{ color: '#9ca3af', fontWeight: 400 }}>(facultatif)</small></label>
                  <input type="date" value={a.date} onChange={(e) => updateActionRecap(s, j, 'date', e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Technicien(s) <small style={{ color: '#9ca3af', fontWeight: 400 }}>(facultatif)</small></label>
                  <SearchableSelect
                    options={techniciens.map((t) => ({ value: t, label: t }))}
                    value={a.technicien}
                    onChange={(val, option) => updateActionRecap(s, j, 'technicien', option?.label || val)}
                    placeholder="Choisir ou saisir"
                    noOptionsText="Tapez le nom puis Entrée"
                    allowCustomValue
                    commitOnBlur
                  />
                </div>
                <div className="form-group">
                  <label>Pièce(s) utilisée(s) <small style={{ color: '#9ca3af', fontWeight: 400 }}>(facultatif)</small></label>
                  <TexteSuggestions
                    liste="pieces"
                    value={a.pieces}
                    onChange={(v) => updateActionRecap(s, j, 'pieces', v)}
                    extra={textesExistants.pieces}
                    placeholder="Ex : Disque dur 500 Go (1)"
                  />
                </div>
              </div>
            </div>
          ))}
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => addActionRecap(s)}>
            <Plus size={14} />
            Ajouter une action à ce service
          </button>
        </div>
      ))}
      <button type="button" className="btn btn-secondary" onClick={addServiceRecap}>
        <Plus size={16} />
        Ajouter un service / équipement
      </button>
    </>
  );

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

          {renderDetailParService()}

          <section className="form-section">
            <span className="form-section__eyebrow">6. Pièce(s) / matériel utilisé(s)</span>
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

          {renderDetailParService()}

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
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ color: '#6b7280', fontSize: 13 }}>Du</span>
                  <input type="date" value={formData.periode_debut} onChange={(e) => handleChange('periode_debut', e.target.value)} />
                  <span style={{ color: '#6b7280', fontSize: 13 }}>au</span>
                  <input type="date" value={formData.periode_fin} min={formData.periode_debut || undefined} onChange={(e) => handleChange('periode_fin', e.target.value)} />
                </div>
                <small style={{ color: '#6b7280' }}>
                  {(() => {
                    // Aperçu de ce qui sera imprimé (dates choisies, sinon dates des actions)
                    const apercu = periodeInterventionTexte(toStoredRecap(formData));
                    if (formData.periode_debut || formData.periode_fin) return `Imprimé : ${apercu}`;
                    return apercu
                      ? `Automatique : ${apercu}${trim(formData.periode) && !arr(formData.recap_services).some((svc) => arr(svc.actions).some((a) => a.date)) ? ' (ancienne saisie)' : ' (d\'après les dates des actions)'}`
                      : 'Vide : une seule date, ou une période ; sinon les dates des actions sont reprises automatiquement.';
                  })()}
                </small>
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
              Un bloc par service / équipement, avec une ou plusieurs actions. Tout est facultatif :
              une case ou un champ laissé vide s'imprime à remplir à la main, et les colonnes
              « Pièce(s) », date et technicien n'apparaissent sur le PDF que si au moins une action les utilise.
            </p>
            {renderBlocsServices()}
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
            <span className="form-section__eyebrow">3.1. Validation par les responsables des services</span>
            {arr(formData.recap_services).some((svc) => trim(svc.service)) ? (
              <>
                <p style={{ color: '#6b7280', fontSize: 13, marginTop: 0 }}>
                  Cochez le ou les service(s) concerné(s) : seuls ceux-là figurent dans le tableau de validation du PDF.
                  Nom et date vides = à remplir à la main.
                </p>
                {arr(formData.recap_services).map((svc, s) => (trim(svc.service) ? (
                  <div key={s} className="form-row" style={{ gridTemplateColumns: '1.6fr 1.2fr 0.8fr', alignItems: 'end' }}>
                    <div className="form-group">
                      <label style={{ ...checkboxRowStyle, fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={svc.a_valider !== false}
                          onChange={(e) => updateServiceRecap(s, 'a_valider', e.target.checked)}
                        />
                        {svc.service}
                      </label>
                    </div>
                    <div className="form-group">
                      <label>Nom et prénom(s) du responsable</label>
                      <input
                        type="text"
                        value={svc.valid_nom}
                        disabled={svc.a_valider === false}
                        onChange={(e) => updateServiceRecap(s, 'valid_nom', e.target.value)}
                        placeholder="Vide = à remplir à la main"
                      />
                    </div>
                    <div className="form-group">
                      <label>Date</label>
                      <input
                        type="date"
                        value={svc.valid_date}
                        disabled={svc.a_valider === false}
                        onChange={(e) => updateServiceRecap(s, 'valid_date', e.target.value)}
                      />
                    </div>
                  </div>
                ) : null))}
              </>
            ) : (
              <p style={{ color: '#6b7280', fontSize: 13, marginTop: 0 }}>
                Nommez au moins un service dans la partie 1 : il apparaîtra ici pour la validation.
                Sans service, le PDF propose des lignes vierges à remplir à la main.
              </p>
            )}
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
