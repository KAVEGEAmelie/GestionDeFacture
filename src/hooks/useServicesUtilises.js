import { useEffect, useState } from 'react';

// Noms de services / lots déjà utilisés dans les proformas et factures
// (titres de section) : proposés comme suggestions dans la proforma, la
// facture et la fiche d'intervention récapitulative. Facultatif : liste vide
// si l'application n'expose pas encore ce canal.
const useServicesUtilises = () => {
  const [services, setServices] = useState([]);
  useEffect(() => {
    let actif = true;
    (async () => {
      try {
        const liste = await window.electronAPI?.documents?.servicesUtilises?.();
        if (actif) setServices(Array.isArray(liste) ? liste : []);
      } catch { /* suggestions facultatives */ }
    })();
    return () => { actif = false; };
  }, []);
  return services;
};

export default useServicesUtilises;
