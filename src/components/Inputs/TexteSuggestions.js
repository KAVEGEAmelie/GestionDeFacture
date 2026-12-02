import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import './TexteSuggestions.css';

// Champ de texte libre avec suggestions en temps réel.
// Chaque champ a sa propre mémoire (`liste`) dans listes_choix, catégorie
// « texte:<liste> » : ce qui est écrit est mémorisé quand le formulaire est
// enregistré (la page appelle memoriserTextesSaisis()), puis proposé dès
// qu'on retape des mots qui s'y trouvent.
// En zone multi-lignes, chaque ligne est une suggestion distincte et une
// suggestion remplace la ligne en cours (on compose phrase par phrase).
// `extra` : textes déjà présents dans les documents (proposés sans être stockés).

const cache = new Map(); // catégorie -> Set de valeurs (partagé entre les champs)
const chargements = new Map();

const categorieDe = (liste) => (liste.includes(':') || liste === 'objet' ? liste : `texte:${liste}`);
const categorieMasquee = (categorie) => `masque:${categorie}`;

const normaliser = (s) => String(s || '')
  .toLowerCase()
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '');

const decouper = (texte, multiline) => {
  const brut = multiline ? String(texte || '').split('\n') : [String(texte || '')];
  return brut.map((l) => l.trim()).filter((l) => l.length >= 3 && l.length <= 600);
};

const charger = (categorie) => {
  if (!chargements.has(categorie)) {
    const api = window.electronAPI?.listes;
    const promesse = api
      ? Promise.all([api.get(categorie), api.get(categorieMasquee(categorie))])
        .then(([valeurs, masquees]) => {
          cache.set(categorie, new Set(valeurs || []));
          cache.set(categorieMasquee(categorie), new Set(masquees || []));
        })
        .catch(() => {})
      : Promise.resolve();
    chargements.set(categorie, promesse);
  }
  return chargements.get(categorie);
};

const memoriser = async (categorie, valeurs) => {
  const api = window.electronAPI?.listes;
  if (!api || valeurs.length === 0) return;
  await charger(categorie);
  const connues = cache.get(categorie) || new Set();
  const masquees = cache.get(categorieMasquee(categorie)) || new Set();
  for (const v of valeurs) {
    if (masquees.has(v)) {
      masquees.delete(v);
      try { await api.delete(categorieMasquee(categorie), v); } catch { /* facultatif */ }
    }
    if (connues.has(v)) continue;
    connues.add(v);
    try { await api.add(categorie, v); } catch { /* facultatif */ }
  }
  cache.set(categorie, connues);
};

const oublier = async (categorie, valeur) => {
  const api = window.electronAPI?.listes;
  (cache.get(categorie) || new Set()).delete(valeur);
  const masquees = cache.get(categorieMasquee(categorie)) || new Set();
  masquees.add(valeur);
  cache.set(categorieMasquee(categorie), masquees);
  if (!api) return;
  try {
    await api.delete(categorie, valeur);
    // Masquée aussi pour qu'elle ne revienne pas depuis les documents existants
    await api.add(categorieMasquee(categorie), valeur);
  } catch { /* facultatif */ }
};

// Champs affichés et leur texte actuel : enregistrés en une fois après
// l'enregistrement du formulaire (un formulaire annulé n'est pas mémorisé).
const saisies = new Map(); // identifiant de champ -> { categorie, valeurs }
let prochainId = 1;

// Mémorise des textes donnés directement (champs déjà fermés au moment de
// l'enregistrement, ex. description saisie dans une fenêtre de ligne).
export const memoriserTextes = (liste, textes, multiline = true) =>
  memoriser(categorieDe(liste), Array.from(new Set((textes || []).flatMap((t) => decouper(t, multiline)))));

export const memoriserTextesSaisis = async () => {
  const parCategorie = new Map();
  saisies.forEach(({ categorie, valeurs }) => {
    parCategorie.set(categorie, [...(parCategorie.get(categorie) || []), ...valeurs]);
  });
  for (const [categorie, valeurs] of parCategorie) {
    await memoriser(categorie, Array.from(new Set(valeurs)));
  }
};

// Début et fin de la ligne où se trouve le curseur
const bornesLigne = (texte, curseur) => {
  const debut = texte.lastIndexOf('\n', Math.max(0, curseur - 1)) + 1;
  const finBrute = texte.indexOf('\n', curseur);
  return [curseur === 0 ? 0 : debut, finBrute === -1 ? texte.length : finBrute];
};

const MAX = 8;

const TexteSuggestions = ({
  liste,
  value,
  onChange,
  multiline = false,
  rows = 3,
  extra = [],
  placeholder,
  className,
  inputRef,
  autoFocus,
  wrapperStyle,
}) => {
  const categorie = categorieDe(liste);
  const champRef = useRef(null);
  const [version, setVersion] = useState(0); // force le recalcul après chargement / oubli
  const [ouvert, setOuvert] = useState(false);
  const [requete, setRequete] = useState('');
  const [actif, setActif] = useState(-1);

  useEffect(() => {
    charger(categorie).then(() => setVersion((v) => v + 1));
  }, [categorie]);

  // Inscrit le texte du champ pour memoriserTextesSaisis()
  const idRef = useRef(null);
  if (idRef.current === null) idRef.current = prochainId++;
  useEffect(() => {
    saisies.set(idRef.current, { categorie, valeurs: decouper(value, multiline) });
  }, [categorie, value, multiline]);
  useEffect(() => {
    const id = idRef.current;
    return () => saisies.delete(id);
  }, []);

  const setRef = (el) => {
    champRef.current = el;
    if (typeof inputRef === 'function') inputRef(el);
    else if (inputRef) inputRef.current = el;
  };

  const extraLignes = useMemo(
    () => (extra || []).flatMap((t) => decouper(t, multiline)),
    [extra, multiline]
  );

  const suggestions = useMemo(() => {
    const mots = normaliser(requete).split(/\s+/).filter(Boolean);
    if (!mots.length || normaliser(requete).trim().length < 2) return [];
    const masquees = cache.get(categorieMasquee(categorie)) || new Set();
    const vues = new Set();
    const resultats = [];
    [...(cache.get(categorie) || []), ...extraLignes].forEach((s) => {
      const n = normaliser(s);
      if (vues.has(n) || masquees.has(s)) return;
      vues.add(n);
      if (n === normaliser(requete).trim()) return; // déjà écrit tel quel
      if (mots.every((m) => n.includes(m))) resultats.push({ texte: s, stocke: (cache.get(categorie) || new Set()).has(s) });
    });
    // Celles qui commencent par la saisie d'abord, puis les plus courtes
    const debut = normaliser(requete).trim();
    return resultats
      .sort((a, b) => (normaliser(b.texte).startsWith(debut) - normaliser(a.texte).startsWith(debut))
        || a.texte.length - b.texte.length)
      .slice(0, MAX);
    // `version` : recalcul quand le cache partagé change (chargement, oubli)
  }, [requete, categorie, extraLignes, version]);

  const majRequete = (texte, curseur) => {
    if (multiline) {
      const [debut] = bornesLigne(texte, curseur);
      setRequete(texte.slice(debut, curseur));
    } else {
      setRequete(texte.slice(0, curseur));
    }
  };

  const handleChange = (e) => {
    onChange(e.target.value);
    majRequete(e.target.value, e.target.selectionStart);
    setOuvert(true);
    setActif(-1);
  };

  const choisir = (suggestion) => {
    const texte = String(value || '');
    const champ = champRef.current;
    let nouveau;
    let curseur;
    if (multiline) {
      const [debut, fin] = bornesLigne(texte, champ ? champ.selectionStart : texte.length);
      nouveau = texte.slice(0, debut) + suggestion + texte.slice(fin);
      curseur = debut + suggestion.length;
    } else {
      nouveau = suggestion;
      curseur = suggestion.length;
    }
    onChange(nouveau);
    setOuvert(false);
    setActif(-1);
    setRequete('');
    requestAnimationFrame(() => {
      if (champRef.current) {
        champRef.current.focus();
        champRef.current.setSelectionRange(curseur, curseur);
      }
    });
  };

  const handleKeyDown = (e) => {
    if (!ouvert || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActif((i) => (i + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActif((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === 'Enter' && actif >= 0) {
      // Entrée n'insère une suggestion que si l'une est sélectionnée au clavier
      e.preventDefault();
      choisir(suggestions[actif].texte);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      setOuvert(false);
      setActif(-1);
    }
  };

  const handleBlur = () => {
    setOuvert(false);
    setActif(-1);
  };

  const supprimer = async (e, suggestion) => {
    e.preventDefault();
    e.stopPropagation();
    await oublier(categorie, suggestion);
    setVersion((v) => v + 1);
  };

  const props = {
    ref: setRef,
    value: value || '',
    onChange: handleChange,
    onKeyDown: handleKeyDown,
    onBlur: handleBlur,
    onClick: (e) => majRequete(e.target.value, e.target.selectionStart),
    placeholder,
    className,
    autoFocus,
  };

  return (
    <div className="texte-suggestions" style={wrapperStyle}>
      {multiline ? <textarea rows={rows} {...props} /> : <input type="text" {...props} />}
      {ouvert && suggestions.length > 0 && (
        <ul className="texte-suggestions__liste" role="listbox">
          {suggestions.map((s, i) => (
            <li
              key={s.texte}
              role="option"
              aria-selected={i === actif}
              className={`texte-suggestions__item${i === actif ? ' is-actif' : ''}`}
              // mousedown : garde le focus dans le champ (pas de blur avant le choix)
              onMouseDown={(e) => { e.preventDefault(); choisir(s.texte); }}
              onMouseEnter={() => setActif(i)}
            >
              <span className="texte-suggestions__texte">{s.texte}</span>
              <button
                type="button"
                className="texte-suggestions__oublier"
                title="Ne plus proposer ce texte"
                aria-label="Ne plus proposer ce texte"
                onMouseDown={(e) => supprimer(e, s.texte)}
              >
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default TexteSuggestions;
