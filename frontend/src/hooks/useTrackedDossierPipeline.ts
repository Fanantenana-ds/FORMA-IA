import { useEffect, useState } from 'react';
import { ApiError, apiService } from '../services/api';
import type { DossierEtat, DossierOfferApprovals } from '../services/dossierSteps';

export interface TrackedDossierPipeline {
  snapshot: DossierEtat | null;
  approvals: DossierOfferApprovals;
  refreshFailed: boolean;
}

const REFRESH_MS = 45_000;
const empty: TrackedDossierPipeline = { snapshot: null, approvals: {}, refreshFailed: false };

async function readOfferApprovals(dossier: DossierEtat): Promise<DossierOfferApprovals> {
  if (dossier.statut_opportunite === 'ARCHIVEE') return {};
  const completed = new Set(dossier.etapes.filter(step => step.etat === 'done').map(step => step.cle));
  if (!completed.has('tdr') || (completed.has('offre_technique') && completed.has('offre_financiere'))) return {};

  let references: { techniqueReviewId?: unknown; financeReviewId?: unknown };
  try {
    // Le stockage local fournit les identifiants de la version ouverte dans le CRM.
    references = JSON.parse(sessionStorage.getItem(`formaia-m2-m3-${dossier.opportunite_id}`) ?? 'null') ?? {};
  } catch {
    return {};
  }
  const verify = async (reviewId: unknown, volet: 'technique' | 'financiere') => {
    if (typeof reviewId !== 'string' || !reviewId) return false;
    const response = await apiService.getOfferReview(reviewId).catch(() => null);
    const review = response?.review;
    return review?.status === 'approved' && review?.agent_id === `agent_m3_${volet}`
      && review.data?.opportunite_id === dossier.opportunite_id;
  };
  const [technique, financiere] = await Promise.all([
    verify(references.techniqueReviewId, 'technique'),
    verify(references.financeReviewId, 'financiere'),
  ]);
  return { technique, financiere };
}

export function useTrackedDossierPipeline(userId: string | undefined, opportunityId: string): TrackedDossierPipeline {
  const [result, setResult] = useState<(TrackedDossierPipeline & { userId: string; opportunityId: string }) | null>(null);

  useEffect(() => {
    if (!userId || !opportunityId) return;
    let active = true;
    let reading = false;
    let queued = false;
    const refresh = async () => {
      if (!active) return;
      if (reading) {
        queued = true;
        return;
      }
      reading = true;
      try {
        const snapshot: DossierEtat = await apiService.getDossierEtat(opportunityId);
        if (!Array.isArray(snapshot?.etapes) || snapshot.opportunite_id !== opportunityId) {
          throw new Error('État du dossier indisponible.');
        }
        if (!active) return;
        const approvals = await readOfferApprovals(snapshot);
        if (active) setResult({ userId, opportunityId, snapshot, approvals, refreshFailed: false });
      } catch (error) {
        if (active) {
          const keepSnapshot = !(error instanceof ApiError && [401, 403, 404].includes(error.status));
          setResult(previous => {
            const last = keepSnapshot && previous?.userId === userId && previous.opportunityId === opportunityId ? previous : empty;
            return { ...last, userId, opportunityId, refreshFailed: true };
          });
        }
      } finally {
        reading = false;
        if (queued) {
          queued = false;
          void refresh();
        }
      }
    };

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const unsubscribe = apiService.onDossierChange(refresh);
    const timer = window.setInterval(refreshWhenVisible, REFRESH_MS);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    void refresh();
    return () => {
      active = false;
      unsubscribe();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [userId, opportunityId]);

  return result?.userId === userId && result?.opportunityId === opportunityId ? result : empty;
}
