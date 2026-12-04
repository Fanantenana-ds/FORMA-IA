import { useEffect, useState } from 'react';
import { apiService } from '../services/api';
import type { OpportuniteCRM } from '../types';

const PIPELINE_REFRESH_MS = 45_000;

const dossierLabels: Record<string, string> = {
  tdr: 'Préparer ou valider le TDR',
  offre_technique: 'Préparer l’offre technique',
  offre_financiere: 'Préparer l’offre financière',
  preparation: 'Organiser le budget et le planning',
  formateur: 'Affecter un formateur',
  session: 'Planifier la session',
  participants: 'Inscrire les participants',
  supports: 'Ajouter les supports de cours',
  seances: 'Renseigner les séances',
  attestations: 'Préparer les attestations',
  facturation: 'Traiter la facturation',
};

export interface DossierPipelineSnapshot {
  stages: { key: string; label: string; detail?: string; count: number }[];
  completed: number;
  unavailable: number;
}

export interface DossierPipelineStatus {
  snapshot: DossierPipelineSnapshot | null;
  refreshFailed: boolean;
}

export function useDossierPipeline(userId: string | undefined, opportunites: OpportuniteCRM[], isLoading: boolean): DossierPipelineStatus | null {
  const [state, setState] = useState<(DossierPipelineStatus & { userId: string }) | null>(null);

  useEffect(() => {
    if (!userId || isLoading) return;
    let active = true;
    let checking = false;
    let lastAttempt = 0;
    const check = async (entries?: OpportuniteCRM[]) => {
      if (!active || checking) return;
      checking = true;
      lastAttempt = Date.now();
      try {
        const currentOpportunities = entries ?? await apiService.getOpportunites();
        const ids = [...new Set(currentOpportunities.filter(item => item.etape !== 'Perdue').map(item => item.id))];
        const groups = new Map<string, { label: string; detail?: string; count: number }>();
        let unavailable = 0;
        let completed = 0;
        for (let index = 0; index < ids.length && active; index += 5) {
          const results = await Promise.allSettled(ids.slice(index, index + 5).map(id => apiService.getDossierEtat(id)));
          for (const result of results) {
            if (result.status === 'rejected' || !Array.isArray(result.value?.etapes)) {
              unavailable += 1;
              continue;
            }
            if (result.value.statut_opportunite === 'ARCHIVEE') continue;
            const action = result.value.prochaine_action;
            if (!action) {
              completed += 1;
              continue;
            }
            const key = String(action.cle ?? action.titre ?? 'autre');
            const existing = groups.get(key);
            if (existing) {
              existing.count += 1;
              if (existing.detail !== action.detail) existing.detail = undefined;
            } else {
              groups.set(key, { label: dossierLabels[key] ?? action.titre ?? 'Étape à vérifier', detail: action.detail, count: 1 });
            }
          }
        }
        if (!active) return;
        const stages = [...groups].map(([key, group]) => ({ key, ...group }))
          .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fr'));
        setState({ userId, snapshot: { stages, completed, unavailable }, refreshFailed: false });
      } catch {
        if (active) {
          setState(previous => ({ userId, snapshot: previous?.userId === userId ? previous.snapshot : null, refreshFailed: true }));
        }
      } finally {
        checking = false;
      }
    };
    const checkWhenVisible = () => {
      if (document.visibilityState === 'visible') void check();
    };
    const checkOnReturn = () => {
      if (Date.now() - lastAttempt >= PIPELINE_REFRESH_MS) checkWhenVisible();
    };
    void check(opportunites.length ? opportunites : undefined);
    const timer = window.setInterval(checkWhenVisible, PIPELINE_REFRESH_MS);
    document.addEventListener('visibilitychange', checkOnReturn);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', checkOnReturn);
    };
  }, [userId, isLoading, opportunites]);

  if (!userId) return null;
  return state?.userId === userId ? state : { snapshot: null, refreshFailed: false };
}
