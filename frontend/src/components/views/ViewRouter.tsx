import React from 'react';
import { DashboardView } from './DashboardView';
import type { DossierPipelineStatus } from '../../hooks/useDossierPipeline';
import { VeilleMarcheView } from './VeilleMarcheView';
import { OpportunitesCrmView } from './OpportunitesCrmView';
import { FormateursStaffView } from './FormateursStaffView';
import { EvaluationCompetencesView } from './EvaluationCompetencesView';
import { SessionsGroupesView } from './SessionsGroupesView';
import { SuiviPresencesView } from './SuiviPresencesView';
import { FacturationDevisView } from './FacturationDevisView';
import { EspaceIAView } from './EspaceIAView';
import { GestionUtilisateursView } from './GestionUtilisateursView';
import { DossiersFormationView } from './DossiersFormationView';
import { ProfileView } from './ProfileView';
import { ParametresView } from './ParametresView';
import type { SubmissionNotification } from '../../services/api';
import {
  MenuSection,
  UserRole,
  AuthUser,
  KPIStats,
  DomainOpportunity,
  VeilleMarche,
  OpportuniteCRM,
  Formateur,
  Session,
  PresenceRecord,
  DevisFacture
} from '../../types';

interface ViewRouterProps {
  notificationTarget: SubmissionNotification | null;
  currentSection: MenuSection;
  currentRole: UserRole;
  kpis: KPIStats;
  domainOpportunities: DomainOpportunity[];
  veilles: VeilleMarche[];
  opportunites: OpportuniteCRM[];
  formateurs: Formateur[];
  sessions: Session[];
  presences: PresenceRecord[];
  factures: DevisFacture[];
  onRefreshData: () => Promise<void>;
  dashboardLoading?: boolean;
  dashboardNotice?: string | null;
  pipeline: DossierPipelineStatus | null;
  trackedDossierId: string;
  onTrackDossier?: (opportunityId: string) => void;
  onShowPipeline?: () => void;
  onNavigateTo: (section: MenuSection) => void;
  onOpenNewOpportunity: () => void;
  onOpenNewSession: () => void;
  /** Seule la Direction peut créer, modifier ou supprimer des formateurs. */
  canManageFormateurs: boolean;
  onOpenNewInvoice: (sessionId?: string, montantHT?: number, client?: string) => void;
  authUser: AuthUser;
  avatarUrl: string | null;
  onUploadAvatar: (file: File) => Promise<void>;
  onDeleteAvatar: () => Promise<void>;
  onUpdateUser: (updates: Pick<AuthUser, 'nom' | 'email'>) => Promise<void>;
  onBackFromProfile: () => void;
}

export const ViewRouter: React.FC<ViewRouterProps> = ({
  notificationTarget,
  currentSection,
  currentRole,
  kpis,
  domainOpportunities,
  veilles,
  opportunites,
  formateurs,
  sessions,
  presences,
  factures,
  onRefreshData,
  dashboardLoading,
  dashboardNotice,
  pipeline,
  trackedDossierId,
  onTrackDossier,
  onShowPipeline,
  onNavigateTo,
  onOpenNewOpportunity,
  onOpenNewSession,
  onOpenNewInvoice,
  canManageFormateurs,
  authUser,
  avatarUrl,
  onUploadAvatar,
  onDeleteAvatar,
  onUpdateUser,
  onBackFromProfile,
}) => {
  switch (currentSection) {
    case 'mon_profil':
      return <ProfileView authUser={authUser} avatarUrl={avatarUrl} onUploadAvatar={onUploadAvatar} onDeleteAvatar={onDeleteAvatar} onUpdateUser={onUpdateUser} onBack={onBackFromProfile} />;
    case 'parametres':
      return <ParametresView authUser={authUser} onBack={onBackFromProfile} />;
    case 'gestion_utilisateurs':
      return currentRole === 'Dir.' ? <GestionUtilisateursView /> : null;
    case 'tableau_de_bord':
      return (
        <DashboardView
          kpis={kpis}
          pipeline={pipeline}
          sessions={sessions}
          factures={factures}
          domainOpportunities={domainOpportunities}
          currentRole={currentRole}
          isLoading={dashboardLoading}
          notice={dashboardNotice}
          onRefresh={onRefreshData}
          onNavigateTo={onNavigateTo}
          authUser={authUser}
        />
      );

    case 'veille_marche':
      return (
        <VeilleMarcheView
          veilles={veilles}
          onTrackDossier={onTrackDossier}
          onNavigateToSection={onNavigateTo}
          onRefreshData={onRefreshData}
          canTriggerDetection={currentRole === 'Dir.' || currentRole === 'Assis.'}
        />
      );

    case 'opportunites_crm':
      return (
        <OpportunitesCrmView
          opportunites={opportunites}
          trackedDossierId={trackedDossierId}
          onTrackDossier={onTrackDossier}
          onOpenNewOpportunity={onOpenNewOpportunity}
          onRefreshData={onRefreshData}
          canDeleteOpportunities={currentRole === 'Dir.' || currentRole === 'Assis.'}
          onNavigateToSection={onNavigateTo}
        />
      );

    case 'formateurs_staff':
      return (
        <FormateursStaffView
          notificationCandidateId={notificationTarget?.kind === 'cv' ? notificationTarget.target_id : undefined}
          formateurs={formateurs}
          sessions={sessions}
          opportunites={opportunites}
          canManage={canManageFormateurs}
          onRefreshData={onRefreshData}
        />
      );

    case 'evaluation_competences':
      return (
        <EvaluationCompetencesView
          formateurs={formateurs}
        />
      );

    case 'sessions_groupes':
      return (
        <SessionsGroupesView
          evaluationNotification={notificationTarget?.kind !== 'cv' ? notificationTarget : undefined}
          sessions={sessions}
          onTrackDossier={onTrackDossier}
          presences={presences}
          onOpenNewSession={onOpenNewSession}
          onRefreshData={onRefreshData}
          canDeleteSessions={currentRole === 'Dir.'}
          readOnly={currentRole === 'Form.'}
          onNavigateToSection={onNavigateTo}
          onOpenNewInvoice={onOpenNewInvoice}
          opportunites={opportunites}
        />
      );

    case 'suivi_presences':
      return <SuiviPresencesView presences={presences} sessions={sessions} readOnly={currentRole === 'Form.'} />;

    case 'facturation_devis':
      return (
        <FacturationDevisView
          factures={factures}
          sessions={sessions}
          onOpenNewInvoice={onOpenNewInvoice}
          onRefreshData={onRefreshData}
          onNavigateToSection={onNavigateTo}
        />
      );

    case 'dossiers_formation':
      return currentRole === 'Form.' ? null : (
        <DossiersFormationView
          opportunites={opportunites}
          trackedDossierId={trackedDossierId}
          onTrackDossier={onTrackDossier}
          sessions={sessions}
          formateurs={formateurs}
          factures={factures}
          onRefreshData={onRefreshData}
          onNavigateTo={onNavigateTo}
          onShowPipeline={onShowPipeline}
          canManagePreparation={currentRole === 'Dir.' || currentRole === 'Assis.'}
          onOpenNewInvoice={onOpenNewInvoice}
        />
      );

    case 'espace_ia':
      return <EspaceIAView readOnly={currentRole === 'Form.'} trainerMode={currentRole === 'Form.'} onNavigateToSection={onNavigateTo} onTrackDossier={onTrackDossier} dashboardStats={kpis as Record<string, unknown>} />;

    default:
      return (
        <DashboardView
          kpis={kpis}
          pipeline={pipeline}
          sessions={sessions}
          factures={factures}
          domainOpportunities={domainOpportunities}
          currentRole={currentRole}
          isLoading={dashboardLoading}
          notice={dashboardNotice}
          onRefresh={onRefreshData}
          onNavigateTo={onNavigateTo}
          authUser={authUser}
        />
      );
  }
};
