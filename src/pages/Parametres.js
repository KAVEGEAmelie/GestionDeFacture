import React, { useState, useEffect } from 'react';
import { Save, Download, Upload, Lock, ShieldCheck, ShieldOff, KeyRound, Copy, FolderOpen, X, Database } from 'lucide-react';
import { useToast } from '../components/Toast/ToastProvider';
import { useConfirm } from '../components/ConfirmDialog/ConfirmProvider';
import { getErrorMessage } from '../utils/errors';
import { insererDonneesTest } from '../utils/donneesTest';
import './Clients.css';

// Bouton de données de test : visible uniquement avec `npm run dev`.
const MODE_DEV = process.env.NODE_ENV === 'development';

const anneeCourante = new Date().getFullYear();

const Parametres = () => {
  const toast = useToast();
  const confirm = useConfirm();
  const [parametres, setParametres] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  // Sécurité (mot de passe de l'application)
  const [security, setSecurity] = useState({ enabled: false, hasPassword: false });
  const [pwdCurrent, setPwdCurrent] = useState('');
  const [pwdNew, setPwdNew] = useState('');
  const [pwdConfirm, setPwdConfirm] = useState('');
  const [isSavingPwd, setIsSavingPwd] = useState(false);

  // Licence / période d'essai
  const [licenseStatus, setLicenseStatus] = useState(null);
  const [statutSauvegarde, setStatutSauvegarde] = useState(null);
  const [activationCode, setActivationCode] = useState('');
  const [isActivating, setIsActivating] = useState(false);

  useEffect(() => {
    loadParametres();
    loadSecurity();
    loadLicense();
    loadStatutSauvegarde();
  }, []);

  const loadStatutSauvegarde = async () => {
    try {
      setStatutSauvegarde(await window.electronAPI.database.getStatutSauvegarde());
    } catch {
      setStatutSauvegarde(null);
    }
  };

  const formatDateHeure = (iso) => (iso
    ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
    : 'aucune pour le moment');

  // Le second dossier est enregistré directement par le processus principal :
  // on met aussi à jour l'état local, pour que « Enregistrer les paramètres »
  // ne réécrive pas l'ancienne valeur.
  const handleChoisirDossier = async () => {
    try {
      const result = await window.electronAPI.database.choisirDossierSauvegarde();
      if (result.canceled) return;
      setParametres((prev) => ({ ...prev, sauvegarde_dossier_secondaire: result.dossier }));
      toast.success('Second dossier de sauvegarde enregistré. Une première copie y a été faite.');
      loadStatutSauvegarde();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Impossible d\'utiliser ce dossier.'));
    }
  };

  const handleRetirerDossier = async () => {
    const ok = await confirm({
      title: 'Retirer le second dossier',
      message: 'Les sauvegardes ne seront plus copiées dans ce dossier. Les copies déjà faites y restent. Continuer ?',
      confirmText: 'Retirer',
      danger: false,
    });
    if (!ok) return;
    try {
      await window.electronAPI.database.retirerDossierSauvegarde();
      setParametres((prev) => {
        const { sauvegarde_dossier_secondaire: _retire, ...reste } = prev;
        return reste;
      });
      loadStatutSauvegarde();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Erreur lors du retrait du dossier.'));
    }
  };

  const loadParametres = async () => {
    const params = await window.electronAPI.parametres.getAll();
    setParametres(params);
  };

  const loadSecurity = async () => {
    try {
      const status = await window.electronAPI.security.getStatus();
      setSecurity(status);
    } catch (error) {
      // silencieux : la section sécurité reste à l'état par défaut
    }
  };

  const loadLicense = async () => {
    try {
      const status = await window.electronAPI.license.getStatus();
      setLicenseStatus(status);
    } catch (error) {
      // module licence indisponible : section masquée
    }
  };

  const handleCopyMachineId = async () => {
    if (!licenseStatus) return;
    try {
      await navigator.clipboard.writeText(licenseStatus.machineId);
      toast.success('ID machine copié dans le presse-papiers.');
    } catch {
      toast.error('Impossible de copier automatiquement.');
    }
  };

  const handleActivateLicense = async (e) => {
    e.preventDefault();
    if (!activationCode.trim()) {
      toast.error("Saisissez le code d'activation reçu.");
      return;
    }
    setIsActivating(true);
    try {
      const res = await window.electronAPI.license.activate(activationCode.trim());
      if (res.success) {
        toast.success('Licence activée avec succès — merci !');
        setActivationCode('');
        loadLicense();
      } else {
        toast.error(res.message || "Code d'activation invalide.");
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Erreur lors de l'activation."));
    } finally {
      setIsActivating(false);
    }
  };

  const resetPwdFields = () => {
    setPwdCurrent('');
    setPwdNew('');
    setPwdConfirm('');
  };

  const handleSavePassword = async (e) => {
    e.preventDefault();
    if (pwdNew.length < 4) {
      toast.error('Le mot de passe doit contenir au moins 4 caractères.');
      return;
    }
    if (pwdNew !== pwdConfirm) {
      toast.error('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setIsSavingPwd(true);
    try {
      await window.electronAPI.security.setPassword({
        currentPassword: pwdCurrent,
        newPassword: pwdNew,
      });
      toast.success(
        security.hasPassword
          ? 'Mot de passe mis à jour avec succès.'
          : 'Mot de passe activé avec succès.'
      );
      resetPwdFields();
      loadSecurity();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Erreur lors de l\'enregistrement du mot de passe.'));
    } finally {
      setIsSavingPwd(false);
    }
  };

  const handleDisablePassword = async () => {
    const ok = await confirm({
      title: 'Désactiver le mot de passe',
      message: 'L\'application ne sera plus protégée par mot de passe au démarrage. Continuer ?',
      confirmText: 'Désactiver',
      danger: true,
    });
    if (!ok) return;

    if (!pwdCurrent) {
      toast.error('Veuillez saisir le mot de passe actuel pour confirmer la désactivation.');
      return;
    }
    setIsSavingPwd(true);
    try {
      await window.electronAPI.security.disable(pwdCurrent);
      toast.success('Mot de passe désactivé.');
      resetPwdFields();
      loadSecurity();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Erreur lors de la désactivation du mot de passe.'));
    } finally {
      setIsSavingPwd(false);
    }
  };

  const handleChange = (key, value) => {
    setParametres({
      ...parametres,
      [key]: value
    });
  };

  const handleImageUpload = (key, successMessage) => (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Veuillez choisir un fichier image (PNG, JPG...).');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Image trop volumineuse (2 Mo maximum).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      handleChange(key, reader.result);
      toast.success(successMessage);
    };
    reader.onerror = () => toast.error('Impossible de lire le fichier image.');
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSignatureUpload = handleImageUpload(
    'signature_image',
    'Image du cachet chargée. Cliquez sur « Enregistrer » pour la conserver.'
  );

  const handleLogoUpload = handleImageUpload(
    'entreprise_logo',
    'Logo chargé. Cliquez sur « Enregistrer » pour la conserver.'
  );

  const handleRemoveSignature = () => {
    handleChange('signature_image', '');
  };

  const handleRemoveLogo = () => {
    handleChange('entreprise_logo', '');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);

    try {
      // Sauvegarder tous les paramètres
      for (const [key, value] of Object.entries(parametres)) {
        await window.electronAPI.parametres.update(key, value);
      }

      window.dispatchEvent(new Event('app:settings-updated'));
      
      toast.success('Paramètres enregistrés avec succès.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Erreur lors de l\'enregistrement des paramètres.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleBackup = async () => {
    try {
      const result = await window.electronAPI.database.backup();
      if (result.canceled) return;
      if (result.success) {
        toast.success('Sauvegarde enregistrée avec succès.');
      }
    } catch (error) {
      toast.error(getErrorMessage(error, 'Erreur lors de la sauvegarde.'));
    }
  };

  const [etapeTest, setEtapeTest] = useState('');

  const handleDonneesTest = async () => {
    const ok = await confirm({
      title: 'Insérer des données de test',
      message: "Des clients, produits, proformas, factures (payées, par situations, avec avoirs), bordereaux, appels d'offres, versements TVA, rapports, attestations et fiches d'intervention vont être ajoutés à la base actuelle. Pensez à sauvegarder la base avant si elle contient de vraies données. Continuer ?",
      confirmText: 'Insérer',
    });
    if (!ok) return;
    try {
      const resume = await insererDonneesTest(setEtapeTest);
      const detail = Object.entries(resume).map(([cle, n]) => `${n} ${cle}`).join(', ');
      toast.success(`Données de test insérées : ${detail || 'rien de nouveau'}.`);
      loadParametres();
    } catch (error) {
      toast.error(getErrorMessage(error, "Erreur lors de l'insertion des données de test."));
    } finally {
      setEtapeTest('');
    }
  };

  const handleRestore = async () => {
    const ok = await confirm({
      title: 'Restaurer une sauvegarde',
      message: 'Attention : la restauration remplacera toutes les données actuelles par celles de la sauvegarde. Cette action est irréversible. Continuer ?',
      confirmText: 'Restaurer',
      danger: true,
    });
    if (!ok) return;
    try {
      const result = await window.electronAPI.database.restore();
      if (result.canceled) return;
      if (result.success) {
        toast.success('Base restaurée avec succès.');
        loadParametres();
      }
    } catch (error) {
      toast.error(getErrorMessage(error, 'Erreur lors de la restauration.'));
    }
  };

  return (
    <div className="page fade-in">
      <div className="page-header">
        <div>
          <h1>Paramètres</h1>
          <p className="subtitle">Configurez les informations de votre entreprise</p>
        </div>
      </div>

      <div className="content-card">
        <form onSubmit={handleSubmit} className="form" style={{ padding: '2rem' }}>
          <div className="form-section">
            <h3 className="form-section-title">Informations de l'entreprise</h3>

            <div className="form-row">
              <div className="form-group">
                <label>Logo de l'entreprise</label>
                <small style={{ color: '#6b7280', fontSize: '0.875rem', marginBottom: '0.5rem', display: 'block' }}>
                  Ce logo sera utilisé dans la barre latérale et dans les PDF.
                </small>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                  <label className="btn btn-secondary" style={{ cursor: 'pointer', marginBottom: 0 }}>
                    <Upload size={18} />
                    Choisir un logo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      style={{ display: 'none' }}
                    />
                  </label>
                  {parametres.entreprise_logo ? (
                    <button type="button" className="btn btn-danger" onClick={handleRemoveLogo}>
                      Retirer le logo
                    </button>
                  ) : null}
                </div>
                {parametres.entreprise_logo ? (
                  <div
                    style={{
                      marginTop: '1rem',
                      padding: '0.75rem',
                      border: '1px solid #e5e7eb',
                      borderRadius: '8px',
                      display: 'inline-block',
                      background: '#f9fafb',
                    }}
                  >
                    <img
                      src={parametres.entreprise_logo}
                      alt="Logo de l'entreprise"
                      style={{ maxWidth: '220px', maxHeight: '120px', display: 'block' }}
                    />
                  </div>
                ) : null}
              </div>

              <div className="form-group">
                <label>Sous-titre de l'application</label>
                <input
                  type="text"
                  value={parametres.application_sous_titre || ''}
                  onChange={(e) => handleChange('application_sous_titre', e.target.value)}
                  placeholder="Gestion Facturation"
                />
              </div>
            </div>
            
            <div className="form-group">
              <label>Nom de l'entreprise</label>
              <input
                type="text"
                value={parametres.entreprise_nom || ''}
                onChange={(e) => handleChange('entreprise_nom', e.target.value)}
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Slogan — ligne 1</label>
                <input
                  type="text"
                  value={parametres.entreprise_slogan1 || ''}
                  onChange={(e) => handleChange('entreprise_slogan1', e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Slogan — ligne 2</label>
                <input
                  type="text"
                  value={parametres.entreprise_slogan2 || ''}
                  onChange={(e) => handleChange('entreprise_slogan2', e.target.value)}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>RCCM</label>
                <input
                  type="text"
                  value={parametres.entreprise_rccm || ''}
                  onChange={(e) => handleChange('entreprise_rccm', e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>NIF</label>
                <input
                  type="text"
                  value={parametres.entreprise_nif || ''}
                  onChange={(e) => handleChange('entreprise_nif', e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label>Adresse</label>
              <input
                type="text"
                value={parametres.entreprise_adresse || ''}
                onChange={(e) => handleChange('entreprise_adresse', e.target.value)}
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Téléphone</label>
                <input
                  type="text"
                  value={parametres.entreprise_tel || ''}
                  onChange={(e) => handleChange('entreprise_tel', e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Cellulaire</label>
                <input
                  type="text"
                  value={parametres.entreprise_cel || ''}
                  onChange={(e) => handleChange('entreprise_cel', e.target.value)}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Email</label>
                <input
                  type="email"
                  value={parametres.entreprise_email || ''}
                  onChange={(e) => handleChange('entreprise_email', e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>UTB</label>
                <input
                  type="text"
                  value={parametres.entreprise_utb || ''}
                  onChange={(e) => handleChange('entreprise_utb', e.target.value)}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Slogan pied de page — ligne 1</label>
                <input
                  type="text"
                  value={parametres.entreprise_slogan_pied1 || ''}
                  onChange={(e) => handleChange('entreprise_slogan_pied1', e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Slogan pied de page — ligne 2</label>
                <input
                  type="text"
                  value={parametres.entreprise_slogan_pied2 || ''}
                  onChange={(e) => handleChange('entreprise_slogan_pied2', e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="form-section">
            <h3 className="form-section-title">Signataire &amp; Cachet</h3>

            <div className="form-row">
              <div className="form-group">
                <label>Titre du signataire</label>
                <input
                  type="text"
                  value={parametres.signataire_titre || ''}
                  onChange={(e) => handleChange('signataire_titre', e.target.value)}
                  placeholder="Le Directeur,"
                />
              </div>

              <div className="form-group">
                <label>Nom du signataire</label>
                <input
                  type="text"
                  value={parametres.signataire_nom || ''}
                  onChange={(e) => handleChange('signataire_nom', e.target.value)}
                  placeholder="Koffi KAVEGE"
                />
              </div>
            </div>

            <div className="form-group">
              <label>Image du cachet et de la signature (scan)</label>
              <small style={{ color: '#6b7280', fontSize: '0.875rem', marginBottom: '0.5rem', display: 'block' }}>
                Importez une image (PNG de préférence, fond transparent) qui sera placée automatiquement
                au-dessus du nom du signataire sur les proformas et factures.
              </small>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <label className="btn btn-secondary" style={{ cursor: 'pointer', marginBottom: 0 }}>
                  <Upload size={18} />
                  Choisir une image
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleSignatureUpload}
                    style={{ display: 'none' }}
                  />
                </label>
                {parametres.signature_image ? (
                  <button type="button" className="btn btn-danger" onClick={handleRemoveSignature}>
                    Retirer l'image
                  </button>
                ) : null}
              </div>
              {parametres.signature_image ? (
                <div
                  style={{
                    marginTop: '1rem',
                    padding: '0.75rem',
                    border: '1px solid #e5e7eb',
                    borderRadius: '8px',
                    display: 'inline-block',
                    background: '#f9fafb',
                  }}
                >
                  <img
                    src={parametres.signature_image}
                    alt="Cachet et signature"
                    style={{ maxWidth: '220px', maxHeight: '120px', display: 'block' }}
                  />
                </div>
              ) : null}
            </div>
          </div>

          <div className="form-section">
            <h3 className="form-section-title">Paramètres de facturation</h3>
            
            <div className="form-group">
              <label>Taux de TVA (%)</label>
              <input
                type="number"
                value={parametres.tva_taux || '18'}
                onChange={(e) => handleChange('tva_taux', e.target.value)}
                min="0"
                max="100"
                step="0.01"
                required
              />
              <small style={{ color: '#6b7280', fontSize: '0.875rem', marginTop: '0.25rem' }}>
                Taux de TVA appliqué par défaut (actuellement: 18%)
              </small>
            </div>
          </div>

          <div className="form-section">
            <h3 className="form-section-title">Numérotation automatique</h3>
            
            <div className="form-row">
              <div className="form-group">
                <label>Compteur Proforma</label>
                <input
                  type="number"
                  value={parametres.proforma_compteur || '5'}
                  onChange={(e) => handleChange('proforma_compteur', e.target.value)}
                  min="0"
                  required
                />
                <small style={{ color: '#6b7280', fontSize: '0.875rem', marginTop: '0.25rem' }}>
                  Prochain numéro: {anneeCourante}/{String(parseInt(parametres.proforma_compteur || 5) + 1).padStart(5, '0')}-ITS
                </small>
              </div>

              <div className="form-group">
                <label>Compteur Facture</label>
                <input
                  type="number"
                  value={parametres.facture_compteur || '17'}
                  onChange={(e) => handleChange('facture_compteur', e.target.value)}
                  min="0"
                  required
                />
                <small style={{ color: '#6b7280', fontSize: '0.875rem', marginTop: '0.25rem' }}>
                  Prochain numéro: {anneeCourante}/{String(parseInt(parametres.facture_compteur || 17) + 1).padStart(5, '0')}-ITS
                </small>
              </div>
            </div>

            <div className="form-group">
              <label>Compteur Bordereau</label>
              <input
                type="number"
                value={parametres.bordereau_compteur || '4'}
                onChange={(e) => handleChange('bordereau_compteur', e.target.value)}
                min="0"
                required
              />
              <small style={{ color: '#6b7280', fontSize: '0.875rem', marginTop: '0.25rem' }}>
                Prochain numéro: {anneeCourante}/{String(parseInt(parametres.bordereau_compteur || 4) + 1).padStart(5, '0')}-ITS
              </small>
            </div>
          </div>

          <div className="form-section">
            <h3 className="form-section-title">Sauvegarde des données</h3>
            <p style={{ color: '#6b7280', fontSize: '0.875rem', marginBottom: '1rem' }}>
              Enregistrez régulièrement une copie de votre base pour ne rien perdre. La restauration remplacera toutes les données actuelles.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary" onClick={handleBackup}>
                <Download size={20} />
                Sauvegarder la base
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleRestore}>
                <Upload size={20} />
                Restaurer une sauvegarde
              </button>
            </div>

            <h4 style={{ margin: '1.5rem 0 0.5rem' }}>Sauvegardes automatiques</h4>
            <p style={{ color: '#6b7280', fontSize: '0.875rem', marginTop: 0 }}>
              Une copie est faite toutes les 15 minutes et à chaque fermeture de l'application.
              {statutSauvegarde && (
                <>
                  <br />
                  Dossier : <code>{statutSauvegarde.principal.dossier}</code> — dernière sauvegarde : {formatDateHeure(statutSauvegarde.principal.derniere)}
                </>
              )}
            </p>

            <p style={{ color: '#6b7280', fontSize: '0.875rem' }}>
              Ce dossier est sur le même disque que l'application : si l'ordinateur tombe en panne, il est perdu
              avec elle. Choisissez un second dossier sur une clé USB, un disque externe ou un dossier
              synchronisé (Google Drive, OneDrive…) pour y recevoir aussi chaque sauvegarde.
            </p>
            {statutSauvegarde?.secondaire ? (
              <div
                style={{
                  padding: '0.75rem 1rem',
                  borderRadius: 8,
                  marginBottom: '0.75rem',
                  background: statutSauvegarde.secondaire.accessible ? '#ecfdf5' : '#fef2f2',
                  color: statutSauvegarde.secondaire.accessible ? '#065f46' : '#991b1b',
                  fontSize: '0.875rem',
                }}
              >
                Second dossier : <code>{statutSauvegarde.secondaire.dossier}</code>
                <br />
                {statutSauvegarde.secondaire.accessible
                  ? `Dernière copie : ${formatDateHeure(statutSauvegarde.secondaire.derniere)}`
                  : 'Dossier inaccessible (clé USB débranchée ?) : les copies reprendront dès qu\'il sera de nouveau disponible.'}
              </div>
            ) : (
              <p style={{ color: '#b45309', fontSize: '0.875rem', fontWeight: 600 }}>
                Aucun second dossier configuré.
              </p>
            )}
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary" onClick={handleChoisirDossier}>
                <FolderOpen size={20} />
                {statutSauvegarde?.secondaire ? 'Changer de second dossier' : 'Choisir un second dossier'}
              </button>
              {statutSauvegarde?.secondaire && (
                <button type="button" className="btn btn-secondary" onClick={handleRetirerDossier}>
                  <X size={20} />
                  Retirer
                </button>
              )}
            </div>
          </div>

          {MODE_DEV && (
            <div className="form-section">
              <h3 className="form-section-title">Données de test (mode développement)</h3>
              <p style={{ color: '#6b7280', fontSize: '0.875rem', marginBottom: '1rem' }}>
                Remplit tous les modules avec des exemples réalistes pour tester l'application.
                Ce bouton n'apparaît pas dans la version installée.
              </p>
              <button type="button" className="btn btn-secondary" onClick={handleDonneesTest} disabled={!!etapeTest}>
                <Database size={20} />
                {etapeTest ? `Insertion : ${etapeTest}…` : 'Insérer des données de test'}
              </button>
            </div>
          )}

          <div className="form-actions">
            <button 
              type="submit" 
              className="btn btn-primary"
              disabled={isSaving}
            >
              <Save size={20} />
              {isSaving ? 'Enregistrement...' : 'Enregistrer les paramètres'}
            </button>
          </div>
        </form>
      </div>

      <div className="content-card" style={{ marginTop: '1.5rem' }}>
        <div className="form" style={{ padding: '2rem' }}>
          <div className="form-section" style={{ marginBottom: 0 }}>
            <h3 className="form-section-title">
              <Lock size={18} style={{ verticalAlign: '-3px', marginRight: '0.4rem' }} />
              Sécurité — Mot de passe de l'application
            </h3>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                marginBottom: '1rem',
                fontSize: '0.9rem',
                fontWeight: 600,
                color: security.enabled ? '#16a34a' : '#6b7280',
              }}
            >
              {security.enabled ? <ShieldCheck size={18} /> : <ShieldOff size={18} />}
              {security.enabled
                ? 'Protection activée : un mot de passe est demandé au démarrage.'
                : 'Protection désactivée : aucun mot de passe n\'est demandé.'}
            </div>

            <p style={{ color: '#6b7280', fontSize: '0.875rem', marginBottom: '1rem' }}>
              {security.hasPassword
                ? 'Pour modifier ou désactiver le mot de passe, saisissez d\'abord le mot de passe actuel.'
                : 'Définissez un mot de passe pour protéger l\'accès à l\'application au démarrage (minimum 4 caractères).'}
            </p>

            <form onSubmit={handleSavePassword}>
              {security.hasPassword && (
                <div className="form-group">
                  <label>Mot de passe actuel</label>
                  <input
                    type="password"
                    value={pwdCurrent}
                    onChange={(e) => setPwdCurrent(e.target.value)}
                    autoComplete="current-password"
                    placeholder="••••••••"
                  />
                </div>
              )}

              <div className="form-row">
                <div className="form-group">
                  <label>{security.hasPassword ? 'Nouveau mot de passe' : 'Mot de passe'}</label>
                  <input
                    type="password"
                    value={pwdNew}
                    onChange={(e) => setPwdNew(e.target.value)}
                    autoComplete="new-password"
                    placeholder="••••••••"
                  />
                </div>

                <div className="form-group">
                  <label>Confirmer le mot de passe</label>
                  <input
                    type="password"
                    value={pwdConfirm}
                    onChange={(e) => setPwdConfirm(e.target.value)}
                    autoComplete="new-password"
                    placeholder="••••••••"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                <button type="submit" className="btn btn-primary" disabled={isSavingPwd}>
                  <ShieldCheck size={20} />
                  {isSavingPwd
                    ? 'Enregistrement...'
                    : security.hasPassword
                    ? 'Mettre à jour le mot de passe'
                    : 'Activer le mot de passe'}
                </button>

                {security.enabled && (
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={handleDisablePassword}
                    disabled={isSavingPwd}
                  >
                    <ShieldOff size={20} />
                    Désactiver
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* ===== Licence ===== */}
      {licenseStatus && (
        <div className="content-card" style={{ marginTop: '1.5rem' }}>
          <div className="form" style={{ padding: '2rem' }}>
            <div className="form-section" style={{ marginBottom: 0 }}>
              <h3 className="form-section-title">
                <KeyRound size={18} style={{ verticalAlign: '-3px', marginRight: '0.4rem' }} />
                Licence
              </h3>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  marginBottom: '1rem',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                  color: licenseStatus.activated ? '#16a34a' : licenseStatus.expired ? '#dc2626' : '#f59e0b',
                }}
              >
                <ShieldCheck size={18} />
                {licenseStatus.activated
                  ? 'Licence activée — utilisation illimitée sur cet ordinateur.'
                  : licenseStatus.expired
                  ? `Période d'essai terminée (${licenseStatus.trialDays} jours).`
                  : `Période d'essai : ${licenseStatus.daysLeft} jour(s) restant(s) sur ${licenseStatus.trialDays}.`}
              </div>

              <div className="form-group">
                <label>ID de cet ordinateur (à communiquer pour l'activation)</label>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <input type="text" value={licenseStatus.machineId} readOnly style={{ fontFamily: 'monospace', fontWeight: 700, maxWidth: '260px' }} />
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyMachineId} title="Copier">
                    <Copy size={16} />
                    Copier
                  </button>
                </div>
              </div>

              {!licenseStatus.activated && (
                <form onSubmit={handleActivateLicense}>
                  <div className="form-group">
                    <label>Code d'activation</label>
                    <textarea
                      value={activationCode}
                      onChange={(e) => setActivationCode(e.target.value)}
                      placeholder="Collez ici le code d'activation reçu de IN-TEL SERVICES…"
                      rows={3}
                      spellCheck={false}
                      style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={isActivating}>
                    <KeyRound size={20} />
                    {isActivating ? 'Vérification…' : 'Activer la licence'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Parametres;
