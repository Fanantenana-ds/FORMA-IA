import { StatCard, StatCards } from '../StatCards';
﻿import React, { useState, useEffect, useRef } from 'react';
import {
  CalendarDays,
  Plus,
  MapPin,
  Users,
  User,
  Search,
  Clock,
  ArrowLeft,
  UserPlus,
  Building2,
  X,
  Check,
  Trash2,
  UserCheck,
  Pencil,
  Copy,
  CheckCheck,
  Link2,
  GraduationCap,
  ClipboardList,
  BookOpen,
  AlertCircle,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { PageHeader } from '../PageHeader';
import { ConfirmDialog, useConfirmDialog } from '../ConfirmDialog';
import { Session, PresenceRecord, MenuSection, OpportuniteCRM } from '../../types';
import { apiService, type SubmissionNotification } from '../../services/api';
import { SessionsM5Panel } from './SessionsM5Panel';
import { listenForVoiceAction, type VoiceActionContext } from '../../services/voiceActionContext';

interface SessionsGroupesViewProps {
  evaluationNotification?: SubmissionNotification | null;
  sessions: Session[];
  onTrackDossier?: (opportunityId: string) => void;
  presences?: PresenceRecord[];
  onOpenNewSession: () => void;
  onRefreshData?: () => Promise<void> | void;
  canDeleteSessions?: boolean;
  readOnly?: boolean;
  onNavigateToSection?: (section: MenuSection) => void;
  onOpenNewInvoice?: (sessionId?: string, montantHT?: number, client?: string) => void;
  opportunites?: OpportuniteCRM[];
}

const mapSessionParticipant = (p: any, sessionId: string, sessionTitle: string): PresenceRecord => ({
  id: String(p.id), participantId: String(p.id), sessionId, sessionTitle,
  nom: p.nom ?? '', prenom: p.prenom ?? '',
  apprenantNom: [p.prenom, p.nom].filter(Boolean).join(' '),
  entreprise: p.entreprise ?? '', poste: p.poste ?? '',
  niveauInitial: p.niveau_initial ?? '', scorePositionnement: p.score_positionnement ?? undefined,
  niveauFinal: p.niveau_final ?? '', scoreTestFinal: p.score_test_final ?? undefined,
  scoreSatisfaction: p.score_satisfaction ?? undefined,
  date: p.date_inscription ? new Date(p.date_inscription).toLocaleDateString('fr-FR') : '',
  statut: 'Absent'
});

export const SessionsGroupesView: React.FC<SessionsGroupesViewProps> = ({
  evaluationNotification,
  sessions,
  onTrackDossier,
  presences: initialPresencesProps = [],
  onOpenNewSession,
  onRefreshData,
  canDeleteSessions = false,
  readOnly = false,
  onNavigateToSection,
  onOpenNewInvoice,
  opportunites = []
}) => {
  // Navigation State: null = list of sessions, session ID = detail view
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [voiceAction, setVoiceAction] = useState<VoiceActionContext | null>(null);
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;

  useEffect(() => listenForVoiceAction([
    'ouvrir_formulaire_seance', 'ouvrir_formulaires_session', 'ouvrir_analyse_niveaux',
    'ouvrir_analyse_satisfaction', 'ouvrir_analyse_presences', 'ouvrir_formulaire_attestation',
  ], context => {
    const prefill = context.prefill ?? {};
    const requestedId = String(prefill.session_id ?? '');
    let match = sessionsRef.current.find(session => session.id === requestedId);
    if (!match) {
      const requestedTitle = String(prefill.nom_formation ?? prefill.session ?? prefill.titre_session ?? '').trim().toLocaleLowerCase('fr-FR');
      if (requestedTitle) {
        const matches = sessionsRef.current.filter(session => session.intitule.trim().toLocaleLowerCase('fr-FR') === requestedTitle);
        if (matches.length === 1) match = matches[0];
      }
    }
    if (match) setSelectedSessionId(match.id);
    setVoiceAction(context);
  }), []);

  // Local state for participants across sessions
  const [presencesList, setPresencesList] = useState<PresenceRecord[]>(initialPresencesProps);

  // Sync when props change
  useEffect(() => {
    setPresencesList((current) => {
      const enrolled = current.filter((item) => Boolean(item.participantId || item.niveauInitial));
      const enrolledIds = new Set(enrolled.map((item) => item.id));
      return [...initialPresencesProps.filter((item) => !enrolledIds.has(item.id)), ...enrolled];
    });
  }, [initialPresencesProps]);

  // Search terms
  const [sessionSearch, setSessionSearch] = useState('');
  const [participantSearch, setParticipantSearch] = useState('');

  // Modal State for adding participant
  const [isAddParticipantModalOpen, setIsAddParticipantModalOpen] = useState(false);
  const [newNom, setNewNom] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newEntreprise, setNewEntreprise] = useState('');
  const [selectedParticipantId, setSelectedParticipantId] = useState('');
  const [participantOptions, setParticipantOptions] = useState<any[]>([]);
  const [participantError, setParticipantError] = useState('');
  const [participantsLoading, setParticipantsLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('Toutes');
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [editingDateSessionId, setEditingDateSessionId] = useState<string | null>(null);
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editLieu, setEditLieu] = useState('');
  const [dateEditError, setDateEditError] = useState('');
  const [savingDates, setSavingDates] = useState(false);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const [sessionDeleteError, setSessionDeleteError] = useState('');
  const [sessionTrainerOptions, setSessionTrainerOptions] = useState<any[]>([]);
  const [editFormateurId, setEditFormateurId] = useState('');
  const [formsFeedback, setFormsFeedback] = useState<{ id: string; text: string; error?: boolean } | null>(null);
  const [publicLinks, setPublicLinks] = useState<{ participant?: string; formateur?: string; post_formation?: string }>({});
  const [publicLinkTokens, setPublicLinkTokens] = useState<{ participant?: string; formateur?: string; post_formation?: string }>({});
  const [publicLinkBusy, setPublicLinkBusy] = useState(false);
  const [deletingLinkKind, setDeletingLinkKind] = useState<'participant' | 'formateur' | 'post_formation' | null>(null);
  const { confirm, dialogProps } = useConfirmDialog();
  const [publicLinkError, setPublicLinkError] = useState('');
  const [publicLinkNotice, setPublicLinkNotice] = useState('');
  const [copiedKind, setCopiedKind] = useState<string | null>(null);
  const [sessionSupports, setSessionSupports] = useState<any[]>([]);
  const [supportsLoading, setSupportsLoading] = useState(false);
  const [supportsError, setSupportsError] = useState('');
  const participantCsvInput = useRef<HTMLInputElement>(null);
  const activeSession = sessions.find((s) => s.id === selectedSessionId);
  const opportunityId = activeSession?.opportuniteId;
  useEffect(() => {
    if (opportunityId) onTrackDossier?.(opportunityId);
  }, [opportunityId, onTrackDossier]);
  const pedagogicalSupports = sessionSupports.filter(item => item.collection === 'support');
  const assessmentSupportReady = pedagogicalSupports.length > 0 && pedagogicalSupports.every(item => item.statut === 'indexe' && Number(item.nb_chunks) > 0);
  const indexedSupportChunks = pedagogicalSupports.reduce((sum, item) => sum + (item.statut === 'indexe' ? Number(item.nb_chunks ?? 0) : 0), 0);

  const copyLink = async (kind: string, url: string) => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
      } else {
        const el = document.createElement('textarea');
        el.value = url; el.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
        document.body.appendChild(el); el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedKind(kind);
      setTimeout(() => setCopiedKind(null), 2500);
    } catch { setPublicLinkError('Impossible de copier automatiquement. Sélectionnez le lien et copiez-le manuellement.'); }
  };

  const generatePublicLink = async (kind: 'participant' | 'formateur' | 'post_formation') => {
    setPublicLinkBusy(true); setPublicLinkError(''); setPublicLinkNotice('');
    try {
      if (!activeSession?.id) throw new Error('Sélectionnez une session avant de générer ce lien.');
      const result = await apiService.createPublicRegistrationLink(kind, activeSession.id);
      const url = new URL(result.path, window.location.origin).toString();
      setPublicLinks(prev => ({ ...prev, [kind]: url }));
      setPublicLinkTokens(prev => ({ ...prev, [kind]: result.token }));
      const modeLabel = kind === 'formateur' ? 'candidature formateur' : assessmentSupportReady ? 'évaluation (supports indexés · 12 questions)' : 'évaluation (mode TDR · 10 questions)';
      setPublicLinkNotice(`Lien ${modeLabel} généré et prêt à partager.`);
    } catch (error) { setPublicLinkError(error instanceof Error ? error.message : 'Génération du lien impossible.'); }
    finally { setPublicLinkBusy(false); }
  };

  const revokePublicLink = async (kind: 'participant' | 'formateur' | 'post_formation') => {
    const token = publicLinkTokens[kind];
    if (!token) { setPublicLinkError('Le jeton de révocation de ce lien est indisponible. Actualisez la session puis réessayez.'); return; }
    const label = kind === 'participant' ? 'inscription participants' : kind === 'formateur' ? 'candidature formateur' : 'évaluation post-formation';
    const ok = await confirm({ title: `Désactiver le lien "${label}"`, message: "L'URL ne sera plus accessible. Les inscriptions et réponses déjà reçues seront conservées.", confirmLabel: 'Désactiver', variant: 'warning' });
    if (!ok) return;
    setDeletingLinkKind(kind); setPublicLinkError('');
    try {
      await apiService.revokePublicRegistrationLink(token);
      setPublicLinks(previous => ({ ...previous, [kind]: undefined }));
      setPublicLinkTokens(previous => ({ ...previous, [kind]: undefined }));
      setPublicLinkNotice(`Le lien « ${label} » a été désactivé. Les réponses déjà reçues sont conservées.`);
    } catch (error) {
      setPublicLinkError(error instanceof Error ? error.message : 'La désactivation du lien a échoué.');
    } finally { setDeletingLinkKind(null); }
  };

  useEffect(() => {
    if (!selectedSessionId) return;
    let cancelled = false;
    setPublicLinks({});
    setPublicLinkTokens({});
    setPublicLinkError(''); setPublicLinkNotice('');
    setSessionSupports([]); setSupportsError(''); setSupportsLoading(true);
    void Promise.allSettled([
      apiService.getSessionPublicLinks(selectedSessionId),
      apiService.getSupports({ session_id: selectedSessionId }),
    ]).then(([linksResult, supportsResult]) => {
      if (cancelled) return;
      if (linksResult.status === 'fulfilled') {
        const links = linksResult.value;
        setPublicLinks({
          participant: links.participant ? new URL(links.participant.path, window.location.origin).toString() : undefined,
          formateur: links.formateur ? new URL(links.formateur.path, window.location.origin).toString() : undefined,
          post_formation: links.post_formation ? new URL(links.post_formation.path, window.location.origin).toString() : undefined,
        });
        setPublicLinkTokens({ participant: links.participant?.token, formateur: links.formateur?.token, post_formation: links.post_formation?.token });
      } else setPublicLinkError("Les liens publics existants n'ont pas pu être chargés.");
      if (supportsResult.status === 'fulfilled') {
        const data = supportsResult.value?.data;
        setSessionSupports(Array.isArray(data) ? data : []);
      } else setSupportsError("Le statut des supports de cette session n'a pas pu être vérifié.");
      setSupportsLoading(false);
    });
    return () => { cancelled = true; };
  }, [selectedSessionId]);

  const startDateEdit = async (session: Session) => {
    setEditingDateSessionId(session.id);
    setEditStartDate(session.dateDebut ?? '');
    setEditEndDate(session.dateFin ?? '');
    setEditLieu(session.lieu ?? '');
    setEditFormateurId(session.formateurId ?? '');
    setDateEditError('');
    try { setSessionTrainerOptions(await apiService.getSessionTrainerOptions()); }
    catch { setSessionTrainerOptions([]); }
  };

  const saveSessionDates = async (sessionId: string) => {
    if (!editStartDate) { setDateEditError('La date de début est obligatoire.'); return; }
    if (editEndDate && editEndDate < editStartDate) { setDateEditError('La date de fin doit suivre la date de début.'); return; }
    setSavingDates(true);
    setDateEditError('');
    try {
      await apiService.updateSession(sessionId, { date_debut: editStartDate, date_fin: editEndDate || null, lieu: editLieu.trim() || null, ...(editFormateurId ? { formateur_id: editFormateurId } : {}) });
      await onRefreshData?.();
      setEditingDateSessionId(null);
    } catch (err) {
      setDateEditError(err instanceof Error ? err.message : 'Impossible de mettre à jour les dates.');
    } finally {
      setSavingDates(false);
    }
  };

  const deleteSession = async (session: Session) => {
    const ok = await confirm({ title: 'Supprimer la session', message: `La formation « ${session.intitule} » et toutes ses séances seront définitivement supprimées.`, confirmLabel: 'Supprimer', variant: 'danger' });
    if (!ok) return;
    setDeletingSessionId(session.id);
    setSessionDeleteError('');
    try {
      await apiService.deleteSession(session.id);
      setPresencesList((previous) => previous.filter((participant) => participant.sessionId !== session.id));
      await onRefreshData?.();
    } catch (error) {
      setSessionDeleteError(error instanceof Error ? error.message : 'La suppression de la formation a échoué.');
    } finally {
      setDeletingSessionId(null);
    }
  };

  // Précharge les inscrits de toutes les sessions dès l'ouverture de la vue.
  // Ainsi, les noms et niveaux sont visibles sur les cartes sans ouvrir chaque session.
  useEffect(() => {
    if (!sessions.length) return;
    let cancelled = false;
    const sessionTitles = new Map<string, string>(sessions.map((session) => [session.id, session.intitule]));
    Promise.allSettled(sessions.map(async (session) => ({
      sessionId: session.id,
      participants: await apiService.getParticipants(session.id)
    }))).then((results) => {
      if (cancelled) return;
      const loadedIds = new Set(sessions.map((session) => session.id));
      const records = results.flatMap((result) => result.status === 'fulfilled'
        ? result.value.participants.map((participant: any) => mapSessionParticipant(participant, result.value.sessionId, sessionTitles.get(result.value.sessionId) ?? ''))
        : []);
      setPresencesList((prev) => [
        ...prev.filter((participant) => !loadedIds.has(participant.sessionId)),
        ...records
      ]);
      if (results.some((result) => result.status === 'rejected')) {
        setParticipantError("Certains inscrits n'ont pas pu être chargés. Actualisez la page pour réessayer.");
      }
    });
    return () => { cancelled = true; };
  }, [sessions]);

  const evaluationSession = sessions.find(session => session.id === evaluationNotification?.target_id);
  useEffect(() => {
    if (!evaluationNotification || !evaluationSession) return;
    const { id, intitule } = evaluationSession;
    setSelectedSessionId(id);
    setParticipantSearch('');
    let cancelled = false;
    void apiService.getParticipants(id).then(participants => {
      if (cancelled) return;
      setPresencesList(previous => [
        ...previous.filter(participant => participant.sessionId !== id),
        ...participants.map(participant => mapSessionParticipant(participant, id, intitule)),
      ]);
    }).catch(() => {
      if (!cancelled) setParticipantError('Les résultats de la session sont momentanément indisponibles.');
    });
    return () => { cancelled = true; };
  }, [evaluationNotification, evaluationSession]);

  useEffect(() => {
    if (evaluationNotification && selectedSessionId === evaluationNotification.target_id) {
      document.getElementById('resultats-participants-session')?.scrollIntoView({ block: 'start' });
    }
  }, [evaluationNotification, selectedSessionId]);

  // Filtered sessions
  const filteredSessions = sessions.filter(
    (s) =>
      s.intitule.toLowerCase().includes(sessionSearch.toLowerCase()) ||
      s.formateur.toLowerCase().includes(sessionSearch.toLowerCase()) ||
      s.code.toLowerCase().includes(sessionSearch.toLowerCase())
  );

  // Filtered participants for active session
  const sessionParticipants = presencesList.filter((p) => p.sessionId === selectedSessionId);
  const filteredParticipants = sessionParticipants.filter(
    (p) =>
      p.apprenantNom.toLowerCase().includes(participantSearch.toLowerCase()) ||
      p.entreprise.toLowerCase().includes(participantSearch.toLowerCase())
  );

  // Submit new participant
  const openAddParticipant = async () => {
    setNewNom(''); setNewEmail(''); setNewEntreprise(''); setSelectedParticipantId(''); setParticipantError('');
    setIsAddParticipantModalOpen(true);
    setParticipantsLoading(true);
    try { setParticipantOptions(await apiService.getParticipants()); }
    catch (err) { setParticipantError(err instanceof Error ? err.message : 'Impossible de charger les participants existants.'); }
    finally { setParticipantsLoading(false); }
  };

  const handleAddParticipantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!newNom.trim() && !selectedParticipantId) || !activeSession) return;
    setParticipantError('');
    setParticipantsLoading(true);
    try {
      const participant: any = selectedParticipantId
        ? participantOptions.find(item => String(item.id) === selectedParticipantId)
        : (newEmail.trim() ? participantOptions.find(item => String(item.email ?? '').trim().toLowerCase() === newEmail.trim().toLowerCase()) : undefined)
          ?? await apiService.createParticipant({ nom: newNom.trim(), email: newEmail.trim() || undefined, entreprise: newEntreprise.trim() || undefined });
      if (!participant) throw new Error('Participant introuvable. Actualisez la liste puis réessayez.');
      await apiService.enrollParticipant(activeSession.id, participant.id);
      const newRecord: PresenceRecord = { id: participant.id, participantId: participant.id, sessionId: activeSession.id, sessionTitle: activeSession.intitule, nom: participant.nom, apprenantNom: [participant.prenom, participant.nom].filter(Boolean).join(' '), entreprise: participant.entreprise ?? '', date: new Date().toLocaleDateString('fr-FR'), statut: 'Absent' };
      setPresencesList((prev) => [newRecord, ...prev]);
    } catch (err) { setParticipantError(err instanceof Error ? err.message : "L'inscription du participant a échoué."); return; }
    finally { setParticipantsLoading(false); }

    // Reset & close modal
    setNewNom('');
    setNewEmail('');
    setNewEntreprise('');
    setSelectedParticipantId('');
    setIsAddParticipantModalOpen(false);
  };

  const importParticipantsCsv = async (file?: File) => {
    if(!file||!activeSession) return;
    setParticipantsLoading(true);setParticipantError('');
    try {
      const lines=(await file.text()).replace(/^\uFEFF/,'').split(/\r?\n/).filter(Boolean);
      const parse=(line:string)=>line.split(/[,;]/).map(s=>s.trim().replace(/^"|"$/g,''));
      if(lines.length<2) throw new Error("Le CSV doit contenir une ligne d'en-têtes et au moins un participant.");
      const headers=parse(lines[0]).map(s=>s.toLowerCase().replaceAll(' ','_'));
      const existing=await apiService.getParticipants(); let added=0;
      for(const line of lines.slice(1)) {
        const cols=parse(line); const row=Object.fromEntries(headers.map((h,i)=>[h,cols[i]??'']));
        const nom=String(row.nom??row.name??'').trim(), prenom=String(row.prenom??row.first_name??'').trim(), email=String(row.email??'').trim().toLowerCase(), entreprise=String(row.organisation??row.entreprise??row.organization??'').trim();
        if(!nom) continue;
        let person:any=existing.find((p:any)=>email&&String(p.email??'').toLowerCase()===email);
        if(!person) { person=await apiService.createParticipant({nom,prenom,email:email||undefined,entreprise:entreprise||undefined}); existing.push(person); }
        try { await apiService.enrollParticipant(activeSession.id,String(person.id)); added++; } catch(e) { if(!(e instanceof Error&&e.message.toLowerCase().includes('déjà inscrit'))) throw e; }
      }
      const people=await apiService.getParticipants(activeSession.id);
      setPresencesList(prev=>[...prev.filter(p=>p.sessionId!==activeSession.id),...people.map((p:any)=>mapSessionParticipant(p,activeSession.id,activeSession.intitule))]);
      setParticipantError('');setFormsFeedback({id:activeSession.id,text:`Import terminé : ${added} inscription(s) traitée(s).`});
    } catch(e) { setParticipantError(e instanceof Error?e.message:'Import CSV impossible. Vérifiez les colonnes nom, prenom, email, organisation.'); }
    finally { setParticipantsLoading(false); if(participantCsvInput.current) participantCsvInput.current.value=''; }
  };

  // Delete participant from session
  const handleDeleteParticipant = async (participantId: string) => {
    if (!activeSession) return;
    try { await apiService.removeParticipant(activeSession.id, participantId); setPresencesList((prev) => prev.filter((p) => p.id !== participantId)); }
    catch (err) { setParticipantError(err instanceof Error ? err.message : 'La désinscription a échoué.'); }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ConfirmDialog {...dialogProps} />
      {/* ========================================== */}
      {/* VUE 1 : LISTE DES SESSIONS ET GROUPES      */}
      {/* ========================================== */}
      {!selectedSessionId && (() => {
        const statusOrder: Record<string, number> = { 'En cours': 0, 'Planifiée': 1, 'Terminée': 2 };
        const sortedFiltered = [...filteredSessions].sort((a, b) => (statusOrder[a.statut] ?? 3) - (statusOrder[b.statut] ?? 3));
        const activeSessions = sortedFiltered.filter(s => s.statut !== 'Terminée');
        const termineesSessions = sortedFiltered.filter(s => s.statut === 'Terminée');
        const countEnCours = sessions.filter(s => s.statut === 'En cours').length;
        const countPlanifiee = sessions.filter(s => s.statut === 'Planifiée').length;
        const countTerminee = sessions.filter(s => s.statut === 'Terminée').length;

        const visibleActive = statusFilter === 'Toutes' || statusFilter === 'En cours' || statusFilter === 'Planifiée'
          ? activeSessions.filter(s => statusFilter === 'Toutes' || s.statut === statusFilter)
          : [];
        const visibleTerminees = statusFilter === 'Toutes' || statusFilter === 'Terminée' ? termineesSessions : [];

        const SessionCard = ({ s }: { readonly s: Session }) => {
          const sessionPresences = presencesList.filter((p) => p.sessionId === s.id);
          const totalInscrits = sessionPresences.length || s.participantsInscrits;
          const isTerminee = s.statut === 'Terminée';

          return (
            <div
              key={s.id}
              className={`bg-white rounded-2xl border shadow-xs flex flex-col gap-4 hover:shadow-sm transition-all ${
                s.statut === 'En cours' ? 'border-l-4 border-l-emerald-400 border-slate-200' :
                s.statut === 'Planifiée' ? 'border-l-4 border-l-blue-400 border-slate-200' :
                'border-slate-200 opacity-80'
              }`}
            >
              {/* Card header */}
              <div className={`px-5 pt-5 ${isTerminee ? 'pb-0' : ''}`}>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="font-mono text-xs font-extrabold text-slate-500 bg-[#F4F5F3] px-2.5 py-0.5 rounded border border-slate-200">{s.code}</span>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                    s.statut === 'En cours' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                    s.statut === 'Planifiée' ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                    'bg-slate-100 text-slate-500'
                  }`}>{s.statut}</span>
                  {s.lieu && <span className="text-xs text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded flex items-center gap-1 font-medium"><MapPin size={12} />{s.lieu}</span>}
                </div>
                <h3 className="text-sm font-extrabold text-[#11162A] leading-snug break-words">{s.intitule}</h3>
                <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-500">
                  <span className="flex items-center gap-1"><User size={12} className="text-slate-400" />{s.formateur}</span>
                  <span className="flex items-center gap-1"><Clock size={12} className="text-slate-400" />{s.dates}</span>
                </div>
              </div>

              {/* Participants chips */}
              <div className="px-5">
                {sessionPresences.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {sessionPresences.slice(0, 6).map((p) => (
                      <span key={p.id} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        {p.apprenantNom}{p.niveauInitial && <span className="text-[#0B1F4D]">· {p.niveauInitial}</span>}
                      </span>
                    ))}
                    {sessionPresences.length > 6 && <span className="text-[10px] text-slate-400 font-semibold py-0.5">+{sessionPresences.length - 6}</span>}
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-400">Aucun participant inscrit.</span>
                )}
              </div>

              {/* Prochaine action badge */}
              <div className="px-5">
                {s.statut === 'Planifiée' && <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-1 text-[10px] font-bold text-blue-700">⚡ Prochaine étape · Envoyer les formulaires de positionnement</span>}
                {s.statut === 'En cours' && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[10px] font-bold text-emerald-700">● Formation en cours · Agents IA disponibles</span>}
                {s.statut === 'Terminée' && <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-[10px] font-bold text-amber-700">✓ Terminée · Attestations & rapport disponibles dans Dossiers</span>}
              </div>

              {/* Inline edit form */}
              {!readOnly && editingDateSessionId === s.id && (
                <div className="px-5 pb-2">
                  <div className="flex flex-wrap items-end gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <label className="text-[11px] font-semibold text-slate-600">Début<input type="date" required value={editStartDate} onChange={(e) => setEditStartDate(e.target.value)} className="block mt-1 px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800" /></label>
                    <label className="text-[11px] font-semibold text-slate-600">Fin<input type="date" min={editStartDate || undefined} value={editEndDate} onChange={(e) => setEditEndDate(e.target.value)} className="block mt-1 px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800" /></label>
                    <label className="text-[11px] font-semibold text-slate-600">Lieu<input type="text" maxLength={200} value={editLieu} onChange={(e) => setEditLieu(e.target.value)} placeholder="Ville et salle" className="block mt-1 min-w-36 px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800" /></label>
                    <label className="text-[11px] font-semibold text-slate-600">Formateur
                      <select value={editFormateurId} onChange={(e) => setEditFormateurId(e.target.value)} className="block mt-1 min-w-44 px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800">
                        <option value="">Conserver l'actuel</option>
                        {sessionTrainerOptions.map((trainer) => <option key={trainer.id} value={trainer.id}>{[trainer.prenom, trainer.nom].filter(Boolean).join(' ')}{trainer.recommandation === 'Oui' ? ' · Recommandé' : ''}{trainer.scoreMoyen != null ? ` · ${Math.round(trainer.scoreMoyen)}/100` : ''}</option>)}
                      </select>
                    </label>
                    <button type="button" disabled={savingDates} onClick={() => void saveSessionDates(s.id)} className="px-3 py-2 bg-[#0B1F4D] text-white rounded-lg text-xs font-bold disabled:opacity-50">{savingDates ? 'Enregistrement…' : 'Enregistrer'}</button>
                    <button type="button" onClick={() => { setEditingDateSessionId(null); setDateEditError(''); }} className="px-3 py-2 bg-slate-200 text-slate-700 rounded-lg text-xs font-bold">Annuler</button>
                    {dateEditError && <span className="w-full text-xs text-red-600">{dateEditError}</span>}
                  </div>
                </div>
              )}

              {/* Footer */}
              <div className="px-5 pb-5 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 mt-auto">
                <div className="flex items-center gap-4">
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Inscrits</div>
                    <div className="text-sm font-extrabold text-[#11162A]">{s.capacityMax ? `${totalInscrits} / ${s.capacityMax}` : `${totalInscrits}`}</div>
                    {s.capacityMax && <div className="w-20 bg-slate-100 h-1.5 rounded-full mt-1 overflow-hidden"><div className="bg-[#0B1F4D] h-full rounded-full" style={{ width: `${Math.min(100, (totalInscrits / s.capacityMax) * 100)}%` }} /></div>}
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Prix / apprenant</div>
                    <div className="text-sm font-extrabold text-[#11162A]">{s.prixUnitaire != null ? `${s.prixUnitaire.toLocaleString()} Ar HT` : '—'}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {!readOnly && <button type="button" title="Modifier dates / formateur" onClick={() => editingDateSessionId === s.id ? setEditingDateSessionId(null) : startDateEdit(s)} className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition-colors"><Pencil size={14} /></button>}
                  {!readOnly && canDeleteSessions && <button type="button" title="Supprimer" disabled={deletingSessionId === s.id} onClick={() => void deleteSession(s)} className="p-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg transition-colors disabled:opacity-50"><Trash2 size={14} /></button>}
                  <button type="button" onClick={() => setSelectedSessionId(s.id)} className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer ${isTerminee ? 'bg-slate-700 hover:bg-slate-800 text-white' : 'bg-[#11162A] hover:bg-[#0B1F4D] text-white'}`}>
                    <Users size={14} /><span>{isTerminee ? 'Voir le dossier →' : 'Agents IA & Inscrits →'}</span>
                  </button>
                </div>
                {formsFeedback?.id === s.id && <div className={`w-full text-xs font-semibold ${formsFeedback.error ? 'text-red-600' : 'text-emerald-700'}`}>{formsFeedback.text}</div>}
              </div>
            </div>
          );
        };

        return (
          <>
            <PageHeader image="formation"
              icon={<CalendarDays size={22} />}
              badge="Suivi des formations"
              title="Sessions & Groupes"
              subtitle="Organisez les sessions, activez les agents IA de suivi et générez les attestations automatiquement."
              actions={!readOnly ? (
                <button onClick={onOpenNewSession} className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25 transition-colors cursor-pointer">
                  <Plus size={14} /><span>Créer une session</span>
                </button>
              ) : undefined}
            />

            {sessionDeleteError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">{sessionDeleteError}</div>}

            <StatCards label="Indicateurs des sessions">
              <StatCard label="Total des sessions" value={sessions.length} icon={<CalendarDays size={17} />}
                action={{ label: 'Voir toutes les sessions', run: () => setStatusFilter('Toutes') }} />
              <StatCard label="En cours" value={countEnCours} icon={<Clock size={17} />}
                action={{ label: 'Voir les sessions en cours', run: () => setStatusFilter('En cours') }} />
              <StatCard label="Planifiées" value={countPlanifiee} icon={<ClipboardList size={17} />}
                action={{ label: 'Voir les sessions planifiées', run: () => setStatusFilter('Planifiée') }} />
              <StatCard label="Terminées" value={countTerminee} icon={<CheckCheck size={17} />}
                action={{ label: 'Voir les sessions terminées', run: () => setStatusFilter('Terminée') }} />
            </StatCards>

            {/* Search + filter chips */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                <input type="text" value={sessionSearch} onChange={(e) => setSessionSearch(e.target.value)} placeholder="Rechercher par intitulé, code ou formateur…" className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0B1F4D]" />
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {(['Toutes', 'En cours', 'Planifiée', 'Terminée'] as const).map(f => (
                  <button key={f} onClick={() => setStatusFilter(f)} className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${statusFilter === f ? 'bg-[#0B1F4D] text-white border-[#0B1F4D]' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'}`}>
                    {f}{f !== 'Toutes' && <span className="ml-1.5 opacity-70">{f === 'En cours' ? countEnCours : f === 'Planifiée' ? countPlanifiee : countTerminee}</span>}
                  </button>
                ))}
              </div>
            </div>

            {/* Active sessions grid */}
            {visibleActive.length > 0 && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {visibleActive.map(s => <React.Fragment key={s.id}>{SessionCard({ s })}</React.Fragment>)}
              </div>
            )}

            {visibleActive.length === 0 && statusFilter !== 'Terminée' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
                <CalendarDays size={28} className="mx-auto text-slate-300 mb-2" />
                <p className="text-sm font-bold text-slate-600">Aucune session active</p>
                <p className="text-xs text-slate-400 mt-1">Créez une nouvelle session ou changez le filtre.</p>
              </div>
            )}

            {/* Archive section — Terminées */}
            {visibleTerminees.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setArchiveOpen(o => !o)}
                  className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2 flex-wrap">
                    <GraduationCap size={15} className="text-slate-400" />
                    Archive — Formations terminées ({visibleTerminees.length})
                    <span className="text-[10px] font-normal text-slate-400 hidden sm:inline">· Ouvrez chaque session puis cliquez "Voir le dossier →"</span>
                    {onNavigateToSection && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onNavigateToSection('dossiers_formation'); }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0B1F4D]/10 text-[#0B1F4D] rounded-lg text-[10px] font-bold hover:bg-[#0B1F4D]/20 transition-colors"
                      >
                        <ExternalLink size={10} />Dossiers de formation
                      </button>
                    )}
                  </span>
                  <span className="shrink-0">{(archiveOpen || statusFilter === 'Terminée') ? '▲' : '▼'}</span>
                </button>
                {(archiveOpen || statusFilter === 'Terminée') && (
                  <div className="mt-3 grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {visibleTerminees.map(s => <React.Fragment key={s.id}>{SessionCard({ s })}</React.Fragment>)}
                  </div>
                )}
              </div>
            )}
          </>
        );
      })()}

      {/* ========================================== */}
      {/* VUE 2 : LISTE DES PARTICIPANTS D'UNE SESSION */}
      {/* ========================================== */}
      {selectedSessionId && activeSession && (
        <div className="space-y-6">
          {/* Back & Session Info Header */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
            <button
              onClick={() => setSelectedSessionId(null)}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold flex items-center gap-1.5 mb-4 transition-colors cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>Retour à la liste des sessions</span>
            </button>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-2.5 py-0.5 rounded text-[10px] font-extrabold bg-blue-100 text-blue-800">
                    Code : {activeSession.code}
                  </span>
                  <span className="text-xs font-bold text-slate-500">
                    Statut : {activeSession.statut}
                  </span>
                </div>
                <h1 className="text-2xl font-extrabold text-[#11162A]">{activeSession.intitule}</h1>
                <p className="text-slate-600 text-xs mt-1 flex flex-wrap gap-x-4 gap-y-1">
                  <span>Formateur : <strong>{activeSession.formateur}</strong></span>
                  <span>• Dates : <strong>{activeSession.dates}</strong></span>
                  <span>• Lieu : <strong>{activeSession.lieu}</strong></span>
                </p>
              </div>

              {/* Boutons d'action participants */}
              {!readOnly && (
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => void openAddParticipant()} className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#0B1F4D] hover:bg-[#06132F] text-white rounded-xl text-xs font-bold shadow-sm transition-colors cursor-pointer">
                    <UserPlus size={15} /><span>Ajouter un participant retenu</span>
                  </button>
                  <input ref={participantCsvInput} type="file" accept=".csv,text/csv" className="hidden" onChange={e=>void importParticipantsCsv(e.target.files?.[0])}/>
                  <button onClick={()=>participantCsvInput.current?.click()} className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors">
                    Importer CSV
                  </button>
                </div>
              )}
            </div>

            {/* ── Bloc liens publics ── */}
            {!readOnly && (
              <div className="mt-5 pt-5 border-t border-slate-100 space-y-4">

                {/* Titre section */}
                <div className="flex items-center gap-2">
                  <Link2 size={16} className="text-slate-500" />
                  <h3 className="text-sm font-extrabold text-[#11162A]">Liens publics de la session</h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 uppercase tracking-wide">Partage externe</span>
                </div>

                {/* Indicateur mode IA — palette navy/or */}
                <div className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${
                  supportsLoading ? 'border-slate-200 bg-slate-50' :
                  assessmentSupportReady
                    ? 'border-[#0A1628]/20 bg-[#0A1628]/5'
                    : 'border-brand-gold/30 bg-amber-50/50'
                }`}>
                  <span className={`shrink-0 ${assessmentSupportReady ? 'text-[#0B1F4D]' : supportsLoading ? 'text-slate-400' : 'text-amber-700'}`}>
                    {assessmentSupportReady ? <Sparkles size={14}/> : <AlertCircle size={14}/>}
                  </span>
                  <div className="min-w-0 flex-1">
                    {supportsLoading ? (
                      <p className="text-xs font-semibold text-slate-500">Vérification des supports de cours…</p>
                    ) : assessmentSupportReady ? (
                      <p className="text-xs font-bold text-[#11162A]">
                        Source des questions : <span className="font-extrabold">supports de cours indexés</span>
                        <span className="ml-2 font-normal text-slate-500">{pedagogicalSupports.length} document(s) · {indexedSupportChunks} passages · 7–10 questions / participant</span>
                      </p>
                    ) : (
                      <p className="text-xs font-bold text-amber-900">
                        Mode secours TDR actif ·
                        <span className="ml-1 font-normal text-amber-700">
                          {pedagogicalSupports.length === 0
                            ? 'Aucun support indexé — questions générées depuis le TDR validé'
                            : `${pedagogicalSupports.filter(i => i.statut !== 'indexe' || Number(i.nb_chunks) <= 0).length} support(s) en cours d'indexation — TDR utilisé en attendant`}
                        </span>
                      </p>
                    )}
                  </div>
                  <div className={`shrink-0 h-2 w-2 rounded-full ${assessmentSupportReady ? 'bg-[#0B1F4D]' : 'bg-brand-gold animate-pulse'}`} />
                </div>

                {/* 3 cartes de liens — palette navy/or, génération séquentielle */}
                <div className="grid gap-4 md:grid-cols-3">
                  {([
                    {
                      kind: 'participant' as const,
                      icon: <ClipboardList size={18}/>,
                      stepNum: '01',
                      label: 'Positionnement',
                      sublabel: 'participants',
                      timing: 'Avant la formation',
                      description: "Test de niveau initial · Envoyez avant le démarrage",
                    },
                    {
                      kind: 'post_formation' as const,
                      icon: <BookOpen size={18}/>,
                      stepNum: '02',
                      label: 'Évaluation',
                      sublabel: 'post-formation',
                      timing: 'Après la formation',
                      description: "Test final + satisfaction · Envoyez à la dernière séance",
                    },
                    {
                      kind: 'formateur' as const,
                      icon: <GraduationCap size={18}/>,
                      stepNum: '03',
                      label: 'Candidature',
                      sublabel: 'formateur externe',
                      timing: 'Recrutement',
                      description: "Profil TDR validé · Pour les formateurs extérieurs",
                    },
                  ]).map(({ kind, icon, stepNum, label, sublabel, timing, description }, cardIndex) => {
                    const url = publicLinks[kind];
                    const isCopied = copiedKind === kind;
                    const isGeneratingThis = publicLinkBusy && !isCopied;
                    // séquentiel : désactiver si une autre carte génère
                    const isBlocked = publicLinkBusy || supportsLoading;
                    const hasLink = !!url;

                    return (
                      <div key={kind}
                        className={`group flex flex-col rounded-2xl border bg-white shadow-sm transition-all duration-200
                          ${hasLink ? 'border-brand-gold/40 shadow-brand-gold/10' : 'border-slate-200 hover:border-slate-300 hover:shadow-md'}`}
                      >
                        {/* Numéro + timing */}
                        <div className="flex items-center justify-between px-4 pt-4 pb-0">
                          <span className="text-[10px] font-black tracking-[0.15em] text-slate-300 uppercase">{stepNum}</span>
                          <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                            hasLink
                              ? 'bg-brand-gold/15 text-amber-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}>{timing}</span>
                        </div>

                        {/* Header */}
                        <div className="flex items-start gap-3 px-4 pt-3 pb-3">
                          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors
                            ${hasLink
                              ? 'bg-[#0A1628] text-brand-gold'
                              : 'bg-slate-100 text-slate-500 group-hover:bg-[#0A1628] group-hover:text-brand-gold'
                            }`}>
                            {icon}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold text-[#11162A] leading-tight">{label}</p>
                            <p className="text-xs font-semibold text-slate-400 leading-tight">{sublabel}</p>
                            <p className="mt-1 text-[10px] leading-relaxed text-slate-400">{description}</p>
                          </div>
                        </div>

                        {/* Séparateur */}
                        <div className="mx-4 border-t border-slate-100" />

                        {/* URL zone */}
                        <div className="mx-4 my-3">
                          {url ? (
                            <div className="rounded-xl border border-brand-gold/20 bg-amber-50/40 px-3 py-2.5">
                              <div className="flex items-center gap-1.5 mb-1.5">
                                <span className="h-1.5 w-1.5 rounded-full bg-brand-gold animate-pulse" />
                                <span className="text-[9px] font-extrabold uppercase tracking-widest text-amber-700">Lien actif</span>
                                <span className="ml-auto text-[9px] text-slate-400 font-medium">
                                  {kind !== 'formateur' ? (assessmentSupportReady ? 'RAG · 7–10 q.' : 'TDR · 7–10 q.') : 'TDR validé'}
                                </span>
                              </div>
                              <a href={url} target="_blank" rel="noreferrer"
                                className="block truncate text-[10px] font-mono text-[#0B1F4D] hover:underline leading-tight">
                                {url}
                              </a>
                            </div>
                          ) : (
                            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-3 text-center">
                              <p className="text-[10px] font-semibold text-slate-400">Aucun lien généré</p>
                              <p className="text-[9px] text-slate-300 mt-0.5">
                                {cardIndex === 0 ? 'Commencez ici' : `Après l'étape ${String(cardIndex).padStart(2,'0')}`}
                              </p>
                            </div>
                          )}
                        </div>

                        {/* Actions */}
                        <div className="mt-auto px-4 pb-4 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            disabled={isBlocked}
                            onClick={() => void generatePublicLink(kind)}
                            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0A1628] px-3 py-2.5 text-[11px] font-extrabold text-white shadow-sm transition-all hover:bg-[#0B1F4D] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {isGeneratingThis ? (
                              <span className="h-3 w-3 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                            ) : hasLink ? (
                              <span className="h-1.5 w-1.5 rounded-full bg-brand-gold" />
                            ) : null}
                            {isGeneratingThis ? 'Génération en cours…' : hasLink ? 'Regénérer' : 'Générer le lien'}
                          </button>

                          {url && (
                            <>
                              <button
                                type="button"
                                onClick={() => void copyLink(kind, url)}
                                title={isCopied ? 'Copié !' : 'Copier le lien'}
                                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-[11px] font-bold transition-all ${
                                  isCopied
                                    ? 'border-brand-gold/40 bg-amber-50 text-amber-800'
                                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                                }`}
                              >
                                {isCopied ? <CheckCheck size={13}/> : <Copy size={13}/>}
                                {isCopied ? 'Copié !' : 'Copier'}
                              </button>

                              <a href={url} target="_blank" rel="noreferrer"
                                className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-2.5 py-2.5 text-slate-400 hover:text-[#0A1628] hover:bg-slate-50 hover:border-slate-300 transition-all"
                              >
                                <ExternalLink size={13}/>
                              </a>

                              <button
                                type="button"
                                disabled={!publicLinkTokens[kind] || deletingLinkKind === kind}
                                onClick={() => void revokePublicLink(kind)}
                                className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-2.5 py-2.5 text-slate-400 hover:text-red-600 hover:bg-red-50 hover:border-red-200 transition-all disabled:opacity-40"
                              >
                                <Trash2 size={13}/>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Messages erreur / succès */}
                {publicLinkError && (
                  <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                    <AlertCircle size={14} className="mt-0.5 shrink-0"/>
                    <span>{publicLinkError}</span>
                  </div>
                )}
                {publicLinkNotice && (
                  <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
                    <Check size={14} className="shrink-0"/>
                    <span>{publicLinkNotice}</span>
                  </div>
                )}

                {publicLinks.formateur && (
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    <strong>Avant de partager le lien formateur :</strong> vérifiez sur la page publique le lieu, les dates et le profil issu du TDR validé.
                  </p>
                )}
              </div>
            )}

            {/* Session Stats Bar */}
            <div className="grid grid-cols-3 gap-3 mt-6 pt-5 border-t border-slate-100">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                <div className="text-[10px] uppercase font-bold text-slate-500">Participants Inscrits</div>
                <div className="text-xl font-extrabold text-[#11162A] mt-0.5">{sessionParticipants.length}</div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                <div className="text-[10px] uppercase font-bold text-slate-500">Capacité Maximale</div>
                <div className="text-xl font-extrabold text-[#11162A] mt-0.5">{activeSession.capacityMax ?? '—'}</div>
              </div>

              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200/80">
                <div className="text-[10px] uppercase font-bold text-emerald-700">Taux de Remplissage</div>
                <div className="text-xl font-extrabold text-emerald-800 mt-0.5">
                  {activeSession.capacityMax ? `${Math.round((sessionParticipants.length / activeSession.capacityMax) * 100)}%` : '—'}
                </div>
              </div>
            </div>
          </div>

          {participantsLoading && <div className="p-3 rounded-xl bg-blue-50 text-blue-800 text-xs font-semibold">Chargement des participants…</div>}
          {participantError && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">{participantError}</div>}

          {/* Participant Filter Search */}
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              value={participantSearch}
              onChange={(e) => setParticipantSearch(e.target.value)}
              placeholder="Filtrer un participant par nom ou organisme..."
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0B1F4D]"
            />
          </div>

          {/* Participants Table List */}
          <div id="resultats-participants-session" className="scroll-mt-36 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="min-w-[1120px]">
              <div className="p-4 bg-[#F4F5F3] border-b border-slate-200 font-bold text-[10px] text-slate-600 uppercase tracking-wider grid grid-cols-14 gap-2 items-center">
                <div className="col-span-2">Nom</div><div className="col-span-2">Prénom</div><div className="col-span-2">Organisme / Entreprise</div><div className="col-span-2">Poste</div><div className="col-span-2">Niveau initial</div><div className="col-span-2">Niveau final</div><div className="col-span-1">Inscription</div><div className="col-span-1 text-center">Action</div>
              </div>

              <div className="divide-y divide-slate-100">
                {filteredParticipants.map((p) => (
                  <div key={p.id} className="p-4 grid grid-cols-14 gap-2 items-center text-xs hover:bg-slate-50 transition-colors">
                    <div className="col-span-2 font-bold text-[#11162A]">{p.nom ?? p.apprenantNom}</div>
                    <div className="col-span-2 text-slate-700">{p.prenom || '—'}</div>
                    <div className="col-span-2 font-semibold text-slate-700 flex items-center gap-1.5"><Building2 size={14} className="shrink-0 text-slate-400"/><span className="truncate">{p.entreprise || '—'}</span></div>
                    <div className="col-span-2 text-slate-700">{p.poste || '—'}</div>
                    <div className="col-span-2"><span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${p.niveauInitial==='Expert'||p.niveauInitial==='Avancé'?'bg-violet-100 text-violet-800':p.niveauInitial==='Normal'?'bg-blue-100 text-blue-800':p.niveauInitial==='Intermédiaire'?'bg-amber-100 text-amber-800':p.niveauInitial==='Débutant'?'bg-slate-100 text-slate-700':'bg-slate-50 text-slate-400'}`}>{p.niveauInitial || 'Non évalué'}</span>{p.scorePositionnement!=null&&<span className="ml-1 text-[10px] text-slate-400">{p.scorePositionnement}%</span>}</div>
                    <div className="col-span-2"><span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${p.niveauFinal==='Expert'||p.niveauFinal==='Avancé'?'bg-violet-100 text-violet-800':p.niveauFinal==='Normal'?'bg-blue-100 text-blue-800':p.niveauFinal==='Intermédiaire'?'bg-amber-100 text-amber-800':p.niveauFinal==='Débutant'?'bg-slate-100 text-slate-700':'bg-slate-50 text-slate-400'}`}>{p.niveauFinal || 'À évaluer'}</span>{p.scoreTestFinal!=null&&<span className="ml-1 text-[10px] text-slate-400">{p.scoreTestFinal}%</span>}</div>
                    <div className="col-span-1 text-slate-500 font-mono text-[10px]">{p.date || '—'}</div>
                    <div className="col-span-1 text-center">{!readOnly && <button onClick={() => handleDeleteParticipant(p.id)} title="Retirer ce participant de la session" className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"><Trash2 size={16} /></button>}</div>
                  </div>
                ))}

              {filteredParticipants.length === 0 && (
                <div className="p-8 text-center text-slate-500">
                  <Users size={28} className="mx-auto text-slate-300 mb-2" />
                  <p className="font-bold text-xs text-slate-700">Aucun participant retenu dans cette session.</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Utilisez le bouton "+ Ajouter un participant retenu" ci-dessus pour l'inscrire.
                  </p>
                </div>
              )}
              </div>
            </div>
          </div>
          <SessionsM5Panel sessionId={activeSession.id} sessionTitle={activeSession.intitule} domain={activeSession.domaine} formationCode={activeSession.formationCode} formateurId={activeSession.formateurId} tauxPresence={activeSession.tauxPresence} sessionStatus={activeSession.statut} sessionDateStart={activeSession.dateDebut} sessionDateEnd={activeSession.dateFin} sessionLocation={activeSession.lieu} sessionTrainer={activeSession.formateur} participants={sessionParticipants.map(p => ({ id:p.id, nom:p.apprenantNom, prenom:(p as any).prenom }))} trainerMode={readOnly} voiceAction={voiceAction} onNavigateToSection={onNavigateToSection} opportuniteId={activeSession.opportuniteId} opportunites={opportunites} onOpenNewInvoice={onOpenNewInvoice} />
        </div>
      )}

      {/* ========================================== */}
      {/* MODAL : AJOUT DE PARTICIPANT              */}
      {/* ========================================== */}
      {isAddParticipantModalOpen && activeSession && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 relative">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#0B1F4D]/10 text-[#0B1F4D] flex items-center justify-center font-bold">
                  <UserPlus size={18} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#11162A]">Inscrire un Participant Retenu</h3>
                  <p className="text-[11px] text-slate-500">Session : {activeSession.code}</p>
                </div>
              </div>

              <button
                onClick={() => setIsAddParticipantModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddParticipantSubmit} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Participant déjà enregistré</label>
                <select value={selectedParticipantId} onChange={(e) => setSelectedParticipantId(e.target.value)} className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-[#0B1F4D] focus:outline-none">
                  <option value="">Créer une nouvelle fiche participant</option>
                  {participantOptions.map((participant) => <option key={participant.id} value={participant.id}>{participant.nom}{participant.email ? ` — ${participant.email}` : ''}</option>)}
                </select>
              </div>
              {!selectedParticipantId && <>
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Nom & Prénom de l'apprenant *
                </label>
                <input
                  type="text"
                  required={!selectedParticipantId}
                  maxLength={50}
                  value={newNom}
                  onChange={(e) => setNewNom(e.target.value)}
                  placeholder="ex: Mihaja Rasoanaivo"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-[#0B1F4D] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Adresse e-mail
                </label>
                <input
                  type="email"
                  maxLength={30}
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="participant@exemple.mg"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-[#0B1F4D] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Entreprise / Organisme
                </label>
                <input
                  type="text"
                  maxLength={30}
                  value={newEntreprise}
                  onChange={(e) => setNewEntreprise(e.target.value)}
                  placeholder="ex: TELMA Madagascar / Orange / BOA"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-[#0B1F4D] focus:outline-none"
                />
              </div>
              </>}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddParticipantModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={participantsLoading}
                  className="px-4 py-2 bg-[#0B1F4D] hover:bg-[#06132F] text-white rounded-xl font-bold shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Check size={16} />
                  <span>Inscrire à la session</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
