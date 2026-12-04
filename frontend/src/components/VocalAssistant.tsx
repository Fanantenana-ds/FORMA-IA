import React, { useEffect, useRef, useState } from 'react';
import { Bot, Check, ChevronDown, Copy, Ellipsis, FileText, Maximize2, Mic, Minimize2, Paperclip, Pause, Pencil, Play, RotateCcw, Send, Square, Volume2, VolumeX, X, Zap } from 'lucide-react';
import { apiService } from '../services/api';
import { canAccessSection, type MenuSection, type OpportuniteCRM, type Session, type UserRole } from '../types';
import { saveVoiceActionContext } from '../services/voiceActionContext';

type Props = {
  currentRole: UserRole;
  currentSection: MenuSection;
  sessions: Session[];
  opportunites: OpportuniteCRM[];
  onNavigate: (section: MenuSection) => void;
  onCreateSession: () => void;
  onCreateOpportunity: () => void;
  onCreateInvoice: () => void;
  dashboardStats?: Record<string, unknown> | null;
};

const actionSections: Record<string, MenuSection> = {
  ouvrir_tableau_bord: 'tableau_de_bord', ouvrir_formateurs: 'formateurs_staff',
  ouvrir_evaluation: 'evaluation_competences', ouvrir_suivi_presences: 'suivi_presences',
  ouvrir_espace_ia: 'espace_ia',
  lancer_veille: 'veille_marche', afficher_opportunites: 'veille_marche',
  afficher_sessions: 'sessions_groupes', afficher_validations: 'espace_ia',
  ouvrir_formulaire_session: 'sessions_groupes', ouvrir_formulaire_seance: 'sessions_groupes',
  ouvrir_formulaires_session: 'sessions_groupes', ouvrir_analyse_niveaux: 'evaluation_competences',
  ouvrir_analyse_satisfaction: 'evaluation_competences', ouvrir_analyse_presences: 'suivi_presences',
  ouvrir_formulaire_attestation: 'sessions_groupes', ouvrir_preparation: 'opportunites_crm',
  ouvrir_formulaire_tdr: 'opportunites_crm', ouvrir_formulaire_offre: 'opportunites_crm',
  ouvrir_facturation: 'facturation_devis',
  ouvrir_chat_rag: 'espace_ia'
};

const contextualActions = new Set([
  'lancer_veille', 'ouvrir_formulaire_tdr', 'ouvrir_formulaire_offre',
  'ouvrir_formulaire_seance', 'ouvrir_formulaires_session', 'ouvrir_analyse_niveaux',
  'ouvrir_analyse_satisfaction', 'ouvrir_analyse_presences', 'ouvrir_formulaire_attestation',
]);

const QUICK_COMMANDS = [
  'Tableau de bord',
  'Lancer la veille',
  'Voir les sessions',
  'Espace IA',
  'Facturation',
  'Nouvelles opportunités',
];

const voiceText = async (text: string, onLine: (index: number) => void, shouldSpeak: () => boolean): Promise<boolean> => {
  if (!("speechSynthesis" in window)) return false;
  const synthesis = window.speechSynthesis;
  let frenchVoices = synthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith('fr'));
  if (!frenchVoices.length) {
    await new Promise(resolve => setTimeout(resolve, 300));
    frenchVoices = synthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith('fr'));
  }
  // Web Speech ne fournit pas de métadonnée de genre : on ne retient que les
  // voix françaises masculines identifiables par leur nom et on ne bascule pas
  // silencieusement vers une voix féminine si aucune n'est installée.
  const maleVoice = frenchVoices.find(v => /\b(paul|thomas|henri|antoine|rémy|remy|male|homme)\b/i.test(v.name));
  if (!maleVoice) return false;
  if (!shouldSpeak()) return true;
  const lines = text.split('\n');
  synthesis.cancel();
  if (synthesis.paused) synthesis.resume();
  return new Promise(resolve => {
    const readLine = (index: number) => {
      if (index >= lines.length || !shouldSpeak()) {
        resolve(true);
        return;
      }
      const line = lines[index];
      if (!line.trim()) {
        readLine(index + 1);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(prepareFrenchSpeech(line));
      utterance.lang = maleVoice.lang;
      utterance.rate = 0.98;
      utterance.pitch = 0.94;
      utterance.voice = maleVoice;
      utterance.onstart = () => onLine?.(index);
      utterance.onend = () => readLine(index + 1);
      utterance.onerror = event => resolve(['canceled', 'interrupted'].includes(event.error));
      synthesis.speak(utterance);
    };
    readLine(0);
  });
};

const cleanAssistantText = (text: string): string => text
  .replace(/\\([\\`*_{}[\]()#+.!|>~-])/g, '$1')
  .replace(/^#{1,6}\s*/gm, '')
  .replace(/\*\*(.*?)\*\*/g, '$1')
  .replace(/__(.*?)__/g, '$1')
  .replace(/^\s*[-*]\s+/gm, '• ')
  .trim();

const prepareFrenchSpeech = (text: string): string => cleanAssistantText(text)
  .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, '$1')
  .replace(/\(s\)/gi, 's')
  .replace(/\b(\d+)\/100\b/g, '$1 sur 100')
  .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (value) => {
    const date = new Date(value + 'T00:00:00Z');
    return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('fr-FR', {
      dateStyle: 'long', timeZone: 'UTC',
    }).format(date);
  })
  .replace(/(\d)\.(\d)/g, '$1,$2')
  .replace(/\bAr\b/g, 'ariary')
  .replace(/\bHT\b/g, 'hors taxes')
  .replace(/\bTTC\b/g, 'toutes taxes comprises')
  .replace(/\bTDR\b/g, 'termes de référence')
  .replace(/\s*%/g, ' pour cent')
  .replace(/\s*[·—;]\s*/g, '. ');

const marketDetectionSummary = (result: any): { displayed: string; spoken: string } => {
  if (result.error) return { displayed: result.error, spoken: result.error };
  const partial = ['partial', 'degraded'].includes(result.status);
  const markets = [...(result?.markets ?? [])].sort((a, b) => Number(b.score ?? 0) - Number(a.score ?? 0));
  const total = Number(result?.total ?? markets.length);
  if (!total) {
    if (partial) {
      const message = 'La recherche reste partielle et aucun résultat n’a pu être retenu à ce stade.';
      return { displayed: message, spoken: message };
    }
    const displayed = `Détection terminée\nAucune opportunité n'a été retenue cette fois-ci. Consultez l'écran Veille pour vérifier les sources et les éventuels critères de filtrage.`;
    return { displayed, spoken: "La détection est terminée, mais aucune opportunité n'a été retenue. Les sources et les critères sont consultables dans l'écran Veille." };
  }
  const shown = markets;
  const details = shown.map((market, index) => {
    const title = String(market.titre ?? 'Opportunité sans titre').trim();
    const score = Number.isFinite(Number(market.score)) ? `${Math.round(Number(market.score))}/100` : 'score non disponible';
    const source = market.sourceSite ? ` · Source : ${market.sourceSite}` : '';
    const deadline = market.echeance ? ` · Échéance : ${market.echeance}` : '';
    return `${index + 1}. ${title} — score ${score}${source}${deadline}`;
  });
  const sourceMode = result.demoMode ? 'Résultats du mode démonstration.' : partial ? 'Analyse partielle. Certaines sources n’ont pas pu être traitées.' : 'Résultats de la veille marché.';
  const more = total > shown.length ? '\nLes autres résultats sont consultables dans l’écran Veille.' : '';
  const count = total === 1 ? 'Une opportunité a été retenue.' : `${total} opportunités ont été retenues et classées par score.`;
  const displayed = `Détection du marché terminée.\n${count}\n${details.join('\n')}${more}\n${sourceMode}\nLe score mesure la pertinence estimée. Chaque opportunité reste à vérifier avant décision.`;
  return { displayed, spoken: displayed };
};

type RetryRequest = { document: File | null; context: string[] };

type HistoryItem =
  | { type: 'user'; text: string; id: number; retry?: RetryRequest }
  | { type: 'ai'; text: string; reportId?: number; action?: string; confiance?: number; execution_plan?: any; execution_result?: any; parametres_manquants?: string[] };

export const VocalAssistant: React.FC<Props> = ({
  currentRole, currentSection, sessions, opportunites, onNavigate,
  onCreateSession, onCreateOpportunity: _onCreateOpportunity, onCreateInvoice: _onCreateInvoice,
  dashboardStats
}) => {
  const [open, setOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(() => {
    try { return localStorage.getItem('formaia:voice-enabled') !== 'false'; } catch { return true; }
  });
  const voiceEnabledRef = useRef(voiceEnabled);
  const optionsRef = useRef<HTMLDivElement>(null);
  const optionsButton = useRef<HTMLButtonElement>(null);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [selectedDocument, setSelectedDocument] = useState<File | null>(null);
  const [lastSpoken, setLastSpoken] = useState('');
  const [playback, setPlayback] = useState<'idle' | 'playing' | 'paused'>('idle');
  const speechSequence = useRef(0);
  const [dossierToOpen, setDossierToOpen] = useState<{ opportunityId: string; sessionId?: string } | null>(null);
  const [answer, setAnswer] = useState<any>(null);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const recognitionRef = useRef<any>(null);
  const busyRef = useRef(false);
  const clarificationContext = useRef<string[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);
  const reportSequence = useRef(0);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [history, busy]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 100);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const closeOptions = (event: PointerEvent) => {
      if (!optionsRef.current?.contains(event.target as Node)) setOptionsOpen(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (optionsOpen) {
        setOptionsOpen(false);
        optionsButton.current?.focus();
      } else if (expanded) {
        setExpanded(false);
        optionsButton.current?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOptions);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOptions);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open, optionsOpen, expanded]);

  useEffect(() => {
    if (!open || !expanded) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [open, expanded]);

  const stopPlayback = () => {
    speechSequence.current += 1;
    window.speechSynthesis?.cancel();
    setPlayback('idle');
  };

  const toggleVoice = () => {
    const enabled = !voiceEnabledRef.current;
    voiceEnabledRef.current = enabled;
    setVoiceEnabled(enabled);
    if (!enabled) stopPlayback();
    try { localStorage.setItem('formaia:voice-enabled', String(enabled)); } catch { /* Préférence en mémoire. */ }
  };

  const speak = (text: string, onLine?: (index: number) => void, onFinish?: () => void) => {
    if (!text) return;
    const sequence = ++speechSequence.current;
    setPlayback('idle');
    setLastSpoken(text);
    if (!voiceEnabledRef.current) {
      onFinish?.();
      return;
    }
    void voiceText(text, index => {
      if (sequence !== speechSequence.current) return;
      if (index === 0) setPlayback('playing');
      onLine?.(index);
    }, () => voiceEnabledRef.current && sequence === speechSequence.current).catch(() => false).then(available => {
      if (sequence !== speechSequence.current) return;
      setPlayback('idle');
      if (!available) setError("La lecture vocale est indisponible. Le compte rendu écrit reste affiché.");
    }).finally(onFinish);
  };

  const togglePlayback = () => {
    if (playback === 'playing') {
      window.speechSynthesis.pause();
      setPlayback('paused');
    } else if (playback === 'paused') {
      window.speechSynthesis.resume();
      setPlayback('playing');
    }
  };

  const presentReply = (reply: Extract<HistoryItem, { type: 'ai' }>) => {
    const reportId = ++reportSequence.current;
    const fullText = cleanAssistantText(reply.text).replace(/(?<=[.!?]) +(?=[«A-ZÀ-ÖØ-Þ])/g, '\n');
    const lines = fullText.split('\n');
    if (!fullText) return;
    setHistory(items => [...items, { ...reply, text: voiceEnabledRef.current ? 'Préparation de la lecture…' : fullText, reportId }]);
    const show = (text: string) => setHistory(items => items.map(item =>
      item.type === 'ai' && item.reportId === reportId ? { ...item, text } : item,
    ));
    speak(fullText, index => show(lines.slice(0, index + 1).join('\n')), () => show(fullText));
  };

  useEffect(() => {
    const onDetectionComplete = (event: Event) => {
      const result = (event as CustomEvent).detail;
      const summary = marketDetectionSummary(result);
      setAnswer({ texte_affiche: summary.displayed, texte_a_lire: summary.spoken, etat: 'detection_terminee' });
      presentReply({ type: 'ai', text: summary.displayed });
    };
    window.addEventListener('forma-ia:vocal-detection-complete', onDetectionComplete);
    return () => window.removeEventListener('forma-ia:vocal-detection-complete', onDetectionComplete);
  }, []);

  const processCommand = async (text = transcript, retry?: RetryRequest) => {
    const command = text.trim();
    if (!command || busyRef.current) return;
    const normalized = command.toLocaleLowerCase('fr-FR').replace(/[.!?]+$/g, '').trim();
    if (/^(confirme|je confirme|oui confirme|confirmer|execute|exécute|valide)$/.test(normalized)) {
      if (!retry && answer?.execution_plan?.intention) await confirmExecution();
      else presentReply({ type: 'ai', text: 'Sélectionnez une action à confirmer dans la conversation.' });
      return;
    }
    if (/^(annule|annuler|stop|j'annule)$/.test(normalized)) {
      clarificationContext.current = [];
      setAnswer(null);
      setTranscript('');
      setError('Action annulée.');
      presentReply({ type: 'ai', text: "D'accord, action annulée." });
      return;
    }
    busyRef.current = true;
    const document = retry ? retry.document : selectedDocument;
    const context = retry?.context ?? [...clarificationContext.current];
    const requestId = ++reportSequence.current;
    setBusy(true); setError('');
    setHistory(h => [...h, { type: 'user', text: command, id: requestId, retry: { document, context } }]);
    if (!retry) setTranscript('');
    try {
      const sessionsDisponibles = sessions.slice(0, 50).map(s => ({
        id: s.id, titre: s.intitule, code: s.code,
        date_debut: s.dateDebut, dates: s.dates, formation_code: s.formationCode
      }));
      setDossierToOpen(null);
      const dossierName = /^(?:(?:où en est|quel est l['’]état de|fais le point sur)\s+(?:le\s+)?dossier)\s+(.+?)\s*[?!.]*$/i.exec(command)?.[1];
      if (dossierName && !document && ['Dir.', 'Assis.'].includes(currentRole)) {
        const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
        const matches = opportunites.filter(item => normalize(item.besoinFormation).includes(normalize(dossierName)));
        let message = 'Aucun dossier accessible ne correspond à cet intitulé. Précisez le nom de la formation.';
        if (matches.length > 1) {
          message = 'Plusieurs dossiers correspondent. Précisez le nom complet : ' + matches.slice(0, 5).map(item => item.besoinFormation).join(' ; ');
        } else if (matches.length === 1) {
          const dossier = matches[0];
          const state = await apiService.getDossierEtat(dossier.id);
          const next = state.prochaine_action;
          message = `${dossier.besoinFormation}\n${state.progression.faites} étapes terminées sur ${state.progression.total} selon le suivi du dossier.`;
          message += next ? `\nProchaine étape à examiner : ${next.titre}. ${next.detail ?? ''}` : '\nAucune prochaine étape signalée par le suivi.';
          setDossierToOpen({ opportunityId: dossier.id, sessionId: state.session_id });
        }
        setAnswer(null);
        presentReply({ type: 'ai', text: message });
        return;
      }
      const result = document
        ? await apiService.analyzeVoiceDocument(document, command)
        : await apiService.sendVoiceCommand({
          texte: command,
          ecran_actuel: currentSection,
          contexte_action: context,
          sessions_disponibles: sessionsDisponibles,
          dashboard_stats: dashboardStats ?? null
        });
      if (result.action_frontend === 'lancer_veille') {
        setHistory(items => items.map(item => item.type === 'user' && item.id === requestId
          ? { ...item, retry: undefined }
          : item));
        if (retry) {
          presentReply({ type: 'ai', text: 'Pour lancer une nouvelle veille, envoyez une nouvelle commande « Lance la veille ».' });
          return;
        }
      }
      setAnswer(result);
      presentReply({
        type: 'ai',
        text: (result.texte_affiche || result.reponse_vocale) + (document && result.sources?.length
          ? '\n\nPassages cités : ' + result.sources.map((source: { fichier: string; page: number }) =>
            `${source.fichier} · ${document.name.toLowerCase().endsWith('.pdf') ? 'page' : 'section'} ${source.page}`).join(' ; ')
          : ''),
        action: result.action_frontend ? String(result.action_frontend) : undefined,
        confiance: result.confiance,
        execution_plan: result.execution_plan,
        parametres_manquants: result.parametres_manquants,
      });
      const action = String(result.action_frontend ?? '');
      const section = actionSections[action];
      if (result.etat === 'a_preciser') clarificationContext.current = [...context, command].slice(-8);
      else clarificationContext.current = [];
      if (section && result.parametres_manquants?.length === 0) {
        if (!canAccessSection(currentRole, section)) {
          setError("Votre rôle ne permet pas d'ouvrir cet écran.");
          presentReply({ type: 'ai', text: "Votre rôle ne permet pas d'ouvrir cet écran." });
          return;
        }
        const context = { action, prefill: result.prefill ?? result.parametres ?? {} };
        if (section === currentSection) {
          window.dispatchEvent(new CustomEvent('forma-ia:vocal-action', { detail: context }));
        } else {
          if (contextualActions.has(action)) saveVoiceActionContext(context);
          onNavigate(section);
        }
      }
      if (action === 'ouvrir_formulaire_session') onCreateSession();
      if (result.prefill && Object.keys(result.prefill).length) {
        try { sessionStorage.setItem('forma_ia_voice_prefill', JSON.stringify(result.prefill)); } catch { /* désactivé */ }
        window.dispatchEvent(new CustomEvent('forma-ia:vocal-prefill', { detail: result.prefill }));
      }
    } catch (e) { setError(e instanceof Error ? e.message : "La commande vocale n'a pas abouti."); }
    finally { busyRef.current = false; setBusy(false); }
  };

  const startListening = () => {
    if (busyRef.current || recognitionRef.current) return;
    const Speech = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Speech) {
      setError('La reconnaissance vocale nécessite Chrome. Vous pouvez saisir la commande ci-dessous.');
      setOpen(true);
      return;
    }
    const recognition = new Speech();
    recognition.lang = 'fr-FR'; recognition.interimResults = true; recognition.maxAlternatives = 1;
    let finalText = '';
    let failed = false;
    recognition.onresult = (event: any) => {
      finalText = '';
      let interimText = '';
      for (let idx = 0; idx < event.results.length; idx++) {
        const t = event.results[idx]?.[0]?.transcript ?? '';
        if (event.results[idx].isFinal) finalText += t;
        else interimText += t;
      }
      setTranscript([finalText.trim(), interimText.trim()].filter(Boolean).join(' '));
    };
    recognition.onerror = (event: any) => {
      failed = true;
      const msgs: Record<string, string> = {
        'not-allowed': 'Autorisez le microphone dans Chrome.',
        'service-not-allowed': 'Service vocal Chrome indisponible.',
        'audio-capture': 'Aucun microphone détecté.',
        'no-speech': 'Aucune parole détectée. Réessayez.',
        network: 'Connexion réseau instable.',
      };
      if (event.error !== 'aborted') setError(msgs[event.error] ?? 'Dictée impossible. Saisissez la commande.');
      setRecording(false);
    };
    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return;
      recognitionRef.current = null;
      setRecording(false);
      if (!failed && finalText.trim()) void processCommand(finalText.trim());
    };
    recognition.onstart = () => setRecording(true);
    recognitionRef.current = recognition;
    setOpen(true); setError(''); setTranscript('');
    try { recognition.start(); } catch {
      recognitionRef.current = null;
      setRecording(false);
      setError('Microphone déjà utilisé.');
    }
  };

  const confirmExecution = async () => {
    const plan = answer?.execution_plan;
    if (!plan?.intention) return;
    setExecuting(true); setError('');
    try {
      const params = { ...(answer.prefill ?? {}), ...(plan.parameters ?? {}), ...(answer.parametres ?? {}) };
      const result = await apiService.executeVoiceAction(plan.intention, params, params);
      setAnswer((prev: any) => ({ ...prev, execution_result: result }));
      setHistory(h => h.map((item, i) =>
        i === h.length - 1 && item.type === 'ai'
          ? { ...item, execution_result: result }
          : item
      ));
      presentReply({ type: 'ai', text: result.message ?? 'Action traitée.' });
    } catch (e) { setError(e instanceof Error ? e.message : "L'action n'a pas pu être exécutée."); }
    finally { setExecuting(false); }
  };

  const closePanel = () => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    recognition?.abort?.();
    setRecording(false);
    setOptionsOpen(false);
    setExpanded(false);
    setOpen(false);
  };

  const messageActionClass = 'inline-flex size-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-brand-gold focus-visible:outline-2 focus-visible:outline-brand-gold disabled:opacity-50';
  const copyMessage = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
    } catch {
      setError("Impossible de copier le message. Sélectionnez le texte pour le copier.");
    }
  };
  const copyButton = (text: string, index: number) => (
    <button type="button" className={messageActionClass}
      title={copiedIndex === index ? 'Copié' : 'Copier le message'}
      aria-label={copiedIndex === index ? 'Message copié' : 'Copier le message'}
      onClick={() => void copyMessage(text, index)}>
      {copiedIndex === index ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
    </button>
  );
  const lastAiItem = [...history].reverse().find(h => h.type === 'ai') as Extract<HistoryItem, { type: 'ai' }> | undefined;

  return (
    <>
      {/* Floating button */}
      <button
        onClick={() => { if (open) closePanel(); else { setOpen(true); setError(''); } }}
        aria-label="Ouvrir l'agent vocal FORMA-IA"
        title="Agent vocal IA — FORMA-IA"
        className="fixed bottom-6 right-6 z-40 h-14 w-14 rounded-full bg-[#0B1F4D] text-white shadow-xl shadow-[#0B1F4D]/30 flex items-center justify-center hover:bg-[#06132F] transition-colors"
      >
        <Bot size={22} />
        <span className={`absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white ${recording ? 'bg-red-500 animate-pulse' : busy ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`}>
          <Mic size={9} />
        </span>
      </button>

      {/* Panel */}
      {open && (
        <div
          className={`fixed flex flex-col overflow-hidden bg-brand-darkNavy ${expanded
            ? 'inset-0 z-[60]'
            : 'bottom-24 right-4 z-40 h-[min(520px,calc(100dvh-7rem))] w-[min(420px,calc(100vw-2rem))] rounded-2xl shadow-2xl shadow-black/40 sm:right-6'}`}
        >
          {/* Header */}
          <div className="flex items-center gap-2.5 px-4 py-3 bg-[#0B1F4D] border-b border-white/10 shrink-0">
            <div className="h-8 w-8 rounded-xl bg-emerald-500/20 flex items-center justify-center">
              <Bot size={16} className="text-emerald-400" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-white leading-none">Agent Vocal IA</div>
              <div className="text-[10px] text-slate-400 mt-0.5 truncate">FORMA-IA · {currentSection.replace(/_/g, ' ')}</div>
            </div>
            <div ref={optionsRef} className="relative shrink-0">
              <button type="button" ref={optionsButton} onClick={() => setOptionsOpen(value => !value)}
                aria-label="Options de l’assistant" aria-expanded={optionsOpen}
                aria-controls={optionsOpen ? 'vocal-assistant-options' : undefined}
                className="grid size-8 place-items-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white">
                <Ellipsis size={17} aria-hidden="true" />
              </button>
              {optionsOpen && (
                <div id="vocal-assistant-options" className="absolute right-0 top-full z-20 mt-2 w-56 rounded-xl border border-white/20 bg-brand-darkNavy p-1.5 text-xs text-white">
                  <button type="button" onClick={toggleVoice} aria-pressed={voiceEnabled} className="vocal-option">
                    {voiceEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                    <span>Lecture vocale</span><span className="ml-auto text-brand-goldLight">{voiceEnabled ? 'Oui' : 'Non'}</span>
                  </button>
                  <button type="button" className="vocal-option" onClick={() => { setExpanded(value => !value); setOptionsOpen(false); }}>
                    {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                    {expanded ? 'Quitter le plein écran' : 'Plein écran'}
                  </button>
                  <button type="button" className="vocal-option" disabled={!voiceEnabled || !lastSpoken} onClick={() => { speak(lastSpoken); setOptionsOpen(false); }}>
                    <Play size={16} /> Réécouter la réponse
                  </button>
                  <button type="button" className="vocal-option" disabled={playback === 'idle'} onClick={() => { stopPlayback(); setOptionsOpen(false); }}>
                    <Square size={16} /> Arrêter la lecture
                  </button>
                  <button type="button" className="vocal-option" disabled={!history.length} onClick={() => {
                    void copyMessage(history.map(item => `${item.type === 'user' ? 'Vous' : 'Assistant'} — ${cleanAssistantText(item.text)}`).join('\n\n'), -1);
                  }}>
                    {copiedIndex === -1 ? <Check size={16} /> : <Copy size={16} />}
                    {copiedIndex === -1 ? 'Conversation copiée' : 'Copier la conversation'}
                  </button>
                </div>
              )}
            </div>
            <button
              onClick={closePanel}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
              aria-label="Fermer"
            >
              <X size={15} />
            </button>
          </div>

          {/* Quick commands */}
          <div className="flex gap-1.5 px-3 py-2 bg-[#0d2460] border-b border-white/10 overflow-x-auto shrink-0 scrollbar-none">
            {QUICK_COMMANDS.map(cmd => (
              <button
                key={cmd}
                onClick={() => void processCommand(cmd)}
                disabled={busy}
                className="shrink-0 rounded-full border border-white/15 px-2.5 py-1 text-[10px] font-medium text-slate-300 hover:bg-white/10 hover:border-emerald-400/50 hover:text-white whitespace-nowrap transition-colors disabled:opacity-40"
              >
                {cmd}
              </button>
            ))}
          </div>

          {/* Chat area */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-3 py-3 space-y-3 bg-[#0a1a40]"
          >
            {history.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-center pb-6">
                <div className="vocal-avatar mb-5" data-listening={recording} aria-hidden="true">
                  <span className="vocal-avatar-ring" />
                  <span className="vocal-avatar-face"><Bot size={31} strokeWidth={1.6} /></span>
                </div>
                <p className="text-sm font-bold text-white">{recording ? 'Je vous écoute…' : 'Que souhaitez-vous faire ?'}</p>
                <p className="mt-1 max-w-xs px-3 text-xs text-slate-300">Dictez ou saisissez votre demande pour commencer.</p>
              </div>
            )}

            {history.map((item, i) =>
              item.type === 'user' ? (
                <div key={i} className="flex flex-col items-end gap-1">
                  <div className="max-w-[78%] rounded-2xl rounded-br-sm bg-[#1a3a7a] px-3.5 py-2.5 text-sm text-white shadow-sm">
                    {item.text}
                  </div>
                  <div className="flex items-center gap-1">
                    {copyButton(item.text, i)}
                    <button type="button" disabled={busy || recording || executing} className={messageActionClass}
                      title="Modifier le message" aria-label="Modifier le message"
                      onClick={() => {
                        setTranscript(item.text);
                        setSelectedDocument(item.retry?.document ?? null);
                        inputRef.current?.focus();
                      }}>
                      <Pencil size={15} aria-hidden="true" />
                    </button>
                    {item.retry && (
                      <button type="button" disabled={busy || recording || executing} className={messageActionClass}
                        title="Réessayer" aria-label="Réessayer"
                        onClick={() => void processCommand(item.text, item.retry)}>
                        <RotateCcw size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div key={i} className="flex gap-2.5">
                  <div className="shrink-0 mt-1 h-7 w-7 rounded-xl bg-emerald-500/15 flex items-center justify-center">
                    <Bot size={13} className="text-emerald-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="rounded-2xl rounded-bl-sm bg-white/8 px-3.5 py-2.5 text-sm text-slate-200 leading-relaxed">
                      <span className="whitespace-pre-line">{cleanAssistantText(item.text)}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {copyButton(cleanAssistantText(item.text), i)}
                      {item.action && item.action !== 'undefined' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/25 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                          <Zap size={8} />
                          {item.action.replace(/_/g, ' ')}
                        </span>
                      )}
                      {item.parametres_manquants && item.parametres_manquants.length > 0 && (
                        <span className="text-[10px] text-amber-400">
                          Préciser : {item.parametres_manquants.join(', ')}
                        </span>
                      )}
                      {item.execution_result && (
                        <span className={`text-[10px] font-semibold ${item.execution_result.success ? 'text-emerald-400' : 'text-red-400'}`}>
                          {item.execution_result.message}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )
            )}

            {/* Typing indicator */}
            {busy && (
              <div className="flex gap-2.5">
                <div className="shrink-0 mt-1 h-7 w-7 rounded-xl bg-emerald-500/15 flex items-center justify-center">
                  <Bot size={13} className="text-emerald-400 animate-pulse" />
                </div>
                <div className="rounded-2xl rounded-bl-sm bg-white/8 px-4 py-3 flex items-center gap-1">
                  {[0, 1, 2].map(j => (
                    <span
                      key={j}
                      className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-bounce"
                      style={{ animationDelay: `${j * 150}ms` }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Error */}
          {error && (
            <div className="px-4 py-2 bg-red-500/10 border-t border-red-500/20 text-xs text-red-300 shrink-0">
              {error}
            </div>
          )}

          {/* Confirm execution */}
          {lastAiItem?.execution_plan?.intention && !lastAiItem?.execution_result && (
            <div className="px-3 py-2 bg-amber-500/10 border-t border-amber-500/20 shrink-0">
              <button
                disabled={executing}
                onClick={() => void confirmExecution()}
                className="w-full rounded-xl bg-amber-500 hover:bg-amber-400 px-3 py-2 text-xs font-bold text-white disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
              >
                <ChevronDown size={13} className="rotate-[-90deg]" />
                {executing ? 'Exécution en cours…' : `Confirmer : ${lastAiItem.execution_plan.intention.replace(/_/g, ' ')}`}
              </button>
            </div>
          )}

          {selectedDocument && (
            <div className="flex items-center gap-2 border-t border-white/10 bg-[#0a1a40] px-3 py-2 text-xs text-slate-200">
              <FileText size={14} className="shrink-0 text-emerald-300" />
              <span className="min-w-0 flex-1 truncate">{selectedDocument.name}</span>
              <span className="shrink-0 text-[10px] text-slate-400">Joignez une question à dicter ou saisir</span>
              <button type="button" onClick={() => setSelectedDocument(null)} className="rounded px-1.5 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Retirer le document">×</button>
            </div>
          )}

          {dossierToOpen && (
            <div className="flex flex-wrap gap-3 bg-[#0B1F4D] px-3 pt-2 text-xs text-white">
              {dossierToOpen && <button type="button" onClick={() => {
                const context = { action: 'ouvrir_dossier_vocal', prefill: dossierToOpen };
                if (currentSection === 'dossiers_formation') {
                  window.dispatchEvent(new CustomEvent('forma-ia:vocal-action', { detail: context }));
                } else {
                  saveVoiceActionContext(context);
                  onNavigate('dossiers_formation');
                }
                setDossierToOpen(null);
              }}>Ouvrir le dossier</button>}
            </div>
          )}
          {recording && (
            <div className="flex shrink-0 items-start gap-3 border-t border-white/10 bg-[#0a1a40] px-4 py-2.5">
              <span className="flex h-6 shrink-0 items-center gap-0.5 text-brand-gold" aria-hidden="true">
                {[8, 14, 21, 12, 17, 8].map((height, index) => (
                  <span key={index} className="w-0.5 rounded-full bg-current motion-safe:animate-[formaVoiceWave_0.8s_ease-in-out_infinite_alternate]"
                    style={{ height, animationDelay: `${index * -110}ms` }} />
                ))}
              </span>
              <div className="min-w-0">
                <p role="status" className="text-xs font-semibold text-brand-gold">Micro actif · écoute en cours</p>
                {transcript && (
                  <p className="mt-1 max-h-20 overflow-y-auto break-words text-sm text-slate-100">{transcript}</p>
                )}
              </div>
            </div>
          )}
          {/* Input */}
          <div className="flex gap-2 p-3 bg-[#0B1F4D] border-t border-white/10 shrink-0">
            <input
              ref={documentInputRef}
              type="file"
              accept=".pdf,.docx,.pptx,.xlsx,.txt,.md"
              className="hidden"
              onChange={event => {
                const file = event.target.files?.[0] ?? null;
                if (file && file.size > 12 * 1024 * 1024) {
                  setError('Le document dépasse la limite de 12 Mo.');
                  event.target.value = '';
                  return;
                }
                setSelectedDocument(file);
                setError('');
                event.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => documentInputRef.current?.click()}
              className="rounded-xl bg-white/10 px-3 text-white transition-colors hover:bg-white/20 disabled:opacity-40"
              aria-label="Joindre un document PDF, Word, PowerPoint ou Excel"
              title="Joindre PDF, DOCX, PPTX, XLSX ou TXT (12 Mo max)"
            >
              <Paperclip size={16} />
            </button>
            <input
              ref={inputRef}
              value={transcript}
              onChange={e => setTranscript(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !recording) void processCommand(); }}
              placeholder={recording ? 'Écoute en cours…' : selectedDocument ? 'Posez une question sur ce document…' : 'Tapez ou dictez une commande…'}
              className="min-w-0 flex-1 rounded-xl bg-white/8 border border-white/15 px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400/50 focus:bg-white/10 transition-colors"
            />
            <button
              onClick={recording ? () => { recognitionRef.current?.stop?.(); } : startListening}
              className={`rounded-xl px-3 transition-colors ${recording ? 'bg-red-500 hover:bg-red-400 animate-pulse' : 'bg-white/10 hover:bg-white/20'} text-white`}
              aria-label={recording ? 'Arrêter la dictée' : 'Dicter'}
            >
              <Mic size={16} />
            </button>
            {playback !== 'idle' && (
              <button
                type="button"
                onClick={togglePlayback}
                aria-label={playback === 'paused' ? 'Reprendre la lecture' : 'Mettre la lecture en pause'}
                title={playback === 'paused' ? 'Reprendre la lecture' : 'Mettre la lecture en pause'}
                className="rounded-xl bg-white/10 px-3 text-white hover:bg-white/20"
              >
                {playback === 'paused' ? <Play size={16} /> : <Pause size={16} />}
              </button>
            )}
            <button
              disabled={busy || recording || !transcript.trim()}
              onClick={() => void processCommand()}
              className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3 text-white disabled:opacity-40 transition-colors"
              aria-label="Envoyer"
            >
              {busy ? <Volume2 size={16} className="animate-pulse" /> : <Send size={16} />}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
