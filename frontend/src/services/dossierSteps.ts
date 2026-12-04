export type DossierStepState = 'done' | 'pending' | 'warning' | 'future';

export interface DossierEtat {
  opportunite_id: string;
  titre?: string | null;
  statut_opportunite?: string;
  etapes: {
    cle: string;
    etat: DossierStepState;
    titre: string;
    detail?: string;
  }[];
  prochaine_action?: { cle: string; detail?: string } | null;
}

export type DossierOfferApprovals = Partial<Record<'technique' | 'financiere', boolean>>;

const phases: { label: string; keys: string[]; review?: keyof DossierOfferApprovals; detail?: string }[] = [
  { label: 'Marché accepté', keys: ['opportunite'] },
  { label: 'TDR validé', keys: ['tdr'] },
  { label: 'Offre technique', keys: ['offre_technique'], review: 'technique', detail: 'Générez et faites valider le volet technique.' },
  { label: 'Offre financière', keys: ['offre_financiere'], review: 'financiere', detail: 'Générez et faites valider le volet financier.' },
  { label: 'Enregistrement de l’offre', keys: ['offre_technique', 'offre_financiere'], detail: 'Enregistrez les deux volets approuvés dans le CRM.' },
  { label: 'Budget et planning', keys: ['preparation'] },
  { label: 'Session et participants', keys: ['formateur', 'session', 'participants'] },
  { label: 'Supports RAG', keys: ['supports'] },
  { label: 'Séances planifiées', keys: ['seances'] },
  { label: 'Attestations', keys: ['attestations'] },
  { label: 'Facturation', keys: ['facturation'] },
];

export function getDossierProgress(dossier: DossierEtat | null, approvals: DossierOfferApprovals = {}) {
  const usable = dossier && dossier.statut_opportunite !== 'ARCHIVEE' ? dossier : null;
  const recorded = new Map(usable?.etapes.map(step => [step.cle, step]));
  const firstIncomplete = usable
    ? phases.findIndex(({ keys, review }) =>
      !(review && approvals[review]) && keys.some(key => recorded.get(key)?.etat !== 'done'))
    : -1;

  return phases.map(({ label, keys, detail: stepDetail }, index) => {
    const independentlyConfirmed = keys.some(key =>
      (key === 'supports' || key === 'facturation') && recorded.get(key)?.etat === 'done');
    const done = Boolean(usable && (independentlyConfirmed || firstIncomplete === -1 || index < firstIncomplete));
    const active = Boolean(usable && index === firstIncomplete);
    const next = usable?.prochaine_action;
    const detail = active ? stepDetail ?? (next && keys.includes(next.cle)
      ? next.detail
      : keys.map(key => recorded.get(key)).find(step => step?.etat === 'pending' || step?.etat === 'warning')?.detail) : undefined;

    return { label, done, active, detail };
  });
}
