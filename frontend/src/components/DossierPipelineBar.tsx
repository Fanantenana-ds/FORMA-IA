import { useEffect, useRef } from 'react';
import { Check, FolderOpen, X } from 'lucide-react';
import type { TrackedDossierPipeline } from '../hooks/useTrackedDossierPipeline';
import { getDossierProgress } from '../services/dossierSteps';
import type { OpportuniteCRM } from '../types';
import './DossierPipelineBar.css';

interface Props {
  dossier: TrackedDossierPipeline;
  opportunities: OpportuniteCRM[];
  selectedDossierId: string;
  onSelectDossier: (id: string) => void;
  onClose: () => void;
}

export function DossierPipelineBar({ dossier, opportunities, selectedDossierId, onSelectDossier, onClose }: Props) {
  const { snapshot, approvals, refreshFailed } = dossier;
  const dossiers = opportunities.filter(item => item.etape !== 'Perdue');
  const showSelectedOption = selectedDossierId && !dossiers.some(item => item.id === selectedDossierId);
  const archived = snapshot?.statut_opportunite === 'ARCHIVEE';
  const progress = getDossierProgress(snapshot, approvals);
  const currentIndex = progress.findIndex(step => step.active);
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const region = track.current;
    const step = region?.querySelector('[aria-current="step"]');
    if (!region || !step) return;
    const visible = region.getBoundingClientRect();
    const placement = step.getBoundingClientRect();
    const offset = placement.right > visible.right ? placement.right - visible.right
      : placement.left < visible.left ? placement.left - visible.left
      : 0;
    if (offset) {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      region.scrollTo({ left: region.scrollLeft + offset, behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  }, [selectedDossierId, currentIndex]);

  return (
    <section className="dashboard-pipeline" aria-labelledby="dashboard-pipeline-title">
      <header className="dashboard-pipeline-header">
        <div className="dashboard-pipeline-title">
          <FolderOpen size={16} aria-hidden="true" />
          <h2 id="dashboard-pipeline-title">Avancement du dossier</h2>
          <select className="dashboard-pipeline-select" aria-label="Dossier suivi"
            value={selectedDossierId} onChange={event => onSelectDossier(event.target.value)}>
            <option value="">Choisir un dossier</option>
            {showSelectedOption && <option value={selectedDossierId}>{snapshot?.titre || 'Dossier sélectionné'}</option>}
            {dossiers.map(item => <option key={item.id} value={item.id}>{item.entreprise}</option>)}
          </select>
        </div>
        <div className="dashboard-pipeline-tools">
          {selectedDossierId && (
            <p className="dashboard-pipeline-time" role="status">
              {refreshFailed ? 'Actualisation indisponible' : archived ? 'Dossier archivé' : snapshot ? '' : 'Chargement…'}
            </p>
          )}
          <button type="button" className="dashboard-pipeline-close" onClick={onClose}
            aria-label="Masquer la barre d’avancement" title="Masquer la barre d’avancement">
            <X size={17} aria-hidden="true" />
          </button>
        </div>
      </header>
      <div ref={track} className="dashboard-pipeline-scroll" role="region" aria-label="Étapes du dossier" tabIndex={0}>
        <ol key={selectedDossierId} className="dashboard-pipeline-steps">
          {progress.map(step => (
            <li key={step.label} aria-current={step.active ? 'step' : undefined} data-complete={step.done || undefined} title={step.detail}>
              <span className="dashboard-pipeline-marker" data-state={step.done ? 'done' : step.active ? 'active' : undefined} aria-hidden="true">
                {step.done ? <Check size={14} strokeWidth={2.75} /> : <span />}
              </span>
              <div className="dashboard-pipeline-step-copy">
                <span className="dashboard-pipeline-phase">{step.label}</span>
                <span className="dashboard-pipeline-states">
                  {step.done ? <span className="dashboard-pipeline-done">Terminé</span>
                    : step.active ? <span className="dashboard-pipeline-task">
                      {step.label === 'Facturation' && step.detail ? step.detail : 'À faire'}
                    </span>
                    : <span>{snapshot && !archived ? 'À venir' : '—'}</span>}
                </span>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
