import { useMemo, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  FileText,
  FolderOpen,
  MapPin,
  RefreshCw,
  Search,
  Users,
  WalletCards,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DossierPipelineStatus } from '../../hooks/useDossierPipeline';
import { buildBillingHistory } from '../../services/dashboardHistory';
import { PageBannerBackground } from '../PageHeader';
import './DashboardView.css';
import {
  canAccessSection,
  type AuthUser,
  type DevisFacture,
  type DomainOpportunity,
  type KPIStats,
  type MenuSection,
  type Session,
  type UserRole,
} from '../../types';

interface DashboardViewProps {
  kpis: KPIStats;
  pipeline: DossierPipelineStatus | null;
  sessions: Session[];
  factures: DevisFacture[];
  domainOpportunities: DomainOpportunity[];
  currentRole: UserRole;
  isLoading?: boolean;
  notice?: string | null;
  onRefresh: () => void | Promise<void>;
  onNavigateTo: (section: MenuSection) => void;
  authUser?: AuthUser | null;
}

const NAVY = '#0B1F4D';
const GOLD = '#D4AF37';
const PRESENCE_TARGET = 85;
const integer = new Intl.NumberFormat('fr-FR');
const amounts = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 });
const dateShort = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
const formatAr = (amount: number) => `${amounts.format(amount)} Ar`;
const countLabel = (count: number, singular: string, plural = `${singular}s`) =>
  `${integer.format(count)} ${count === 1 ? singular : plural}`;

const focusClass = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-navy';

function greeting(user?: AuthUser | null) {
  const name = user?.nom.trim().split(/\s+/)[0];
  const prefix = new Date().getHours() < 18 ? 'Bonjour' : 'Bonsoir';
  if (!name) return prefix;
  const displayName = name === name.toLocaleUpperCase('fr') ? name[0] + name.slice(1).toLocaleLowerCase('fr') : name;
  return `${prefix}, ${displayName}`;
}

function Panel({ title, description, icon, action, children }: {
  title: string;
  description?: string;
  icon: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="dashboard-panel">
      <header className="dashboard-panel-header">
        <div className="dashboard-panel-title">
          <span className="dashboard-icon" aria-hidden="true">{icon}</span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold leading-tight tracking-tight sm:text-xl">{title}</h2>
            {description && <p className="mt-1 text-sm text-brand-navy/75">{description}</p>}
          </div>
        </div>
        {action}
      </header>
      <div className="dashboard-panel-content">{children}</div>
    </section>
  );
}

function OpenSection({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`dashboard-link ${focusClass}`}>
      {children} <ArrowUpRight size={15} className="shrink-0" aria-hidden="true" />
    </button>
  );
}

function StatusMessage({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="dashboard-empty">
      {children}
    </p>
  );
}

function Metric({ label, value, detail, icon, action, attendance }: {
  label: string;
  value: string;
  detail: string;
  icon: ReactNode;
  action?: { label: string; run: () => void };
  attendance?: number;
}) {
  const content = (
    <>
      <span className="dashboard-metric-header">
        <span className="dashboard-icon dashboard-metric-icon" aria-hidden="true">{icon}</span>
        <span className="dashboard-metric-heading">{label}</span>
      </span>
      <span className="dashboard-metric-value">{value}</span>
      <span className="dashboard-metric-detail">{detail}</span>
      {attendance !== undefined && (
        <span className="dashboard-attendance" aria-hidden="true">
          <span style={{ width: `${Math.min(100, Math.max(0, attendance))}%` }} />
          <span className="dashboard-attendance-target" style={{ left: `${PRESENCE_TARGET}%` }} />
        </span>
      )}
      {action && (
        <span className="dashboard-metric-footer">
          {action.label} <ChevronRight size={15} aria-hidden="true" />
        </span>
      )}
    </>
  );
  if (!action) return <article className="dashboard-metric">{content}</article>;
  return (
    <button type="button" className={`dashboard-metric ${focusClass}`} onClick={action.run}>
      {content}
    </button>
  );
}

export function DashboardView({
  kpis,
  pipeline,
  sessions,
  factures,
  domainOpportunities,
  currentRole,
  isLoading = false,
  notice,
  onRefresh,
  onNavigateTo,
  authUser,
}: DashboardViewProps) {
  const [refreshing, setRefreshing] = useState(false);
  const canReadDossiers = pipeline !== null;
  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const billingHistory = useMemo(() => buildBillingHistory(factures, new Date()), [factures]);
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const upcoming = sessions
    .filter(session => (session.statut === 'En cours' || session.statut === 'Planifiée') && session.dateDebut && (session.dateFin ?? session.dateDebut) >= todayKey)
    .sort((a, b) => (a.dateDebut ?? '').localeCompare(b.dateDebut ?? ''))
    .slice(0, 4);
  const domainTotal = domainOpportunities.reduce((sum, item) => sum + item.nombre, 0);
  const hasAttendance = currentRole === 'Dir.' && !kpis.presenceIndisponible && kpis.participantsFormes > 0;
  const reviewedPipeline = pipeline?.snapshot;
  const toAdvance = reviewedPipeline?.stages.reduce((total, stage) => total + stage.count, 0) ?? 0;
  const overdueInvoices = kpis.facturesEnRetard ?? 0;
  const collected = kpis.chiffreAffairesEncaisse;
  const remaining = kpis.montantImpaye;
  const canPlotCollection = !isLoading && collected !== undefined && remaining !== undefined
    && Number.isFinite(collected + remaining) && collected >= 0 && remaining >= 0;
  const collectedShare = canPlotCollection && collected + remaining > 0
    ? collected / (collected + remaining) * 100
    : null;
  const documents: { label: string; detail: string; count?: number; section: MenuSection }[] = [
    { label: 'TDR', detail: 'Termes de référence', count: kpis.tdrGeneres, section: 'dossiers_formation' },
    { label: 'Offres', detail: 'Offres enregistrées', count: kpis.offresGenerees, section: 'dossiers_formation' },
    { label: 'Attestations', detail: 'Documents de fin de formation', count: kpis.attestationsGenerees, section: 'sessions_groupes' },
    { label: 'Relances', detail: 'Relances enregistrées', count: kpis.relancesEnvoyees, section: 'facturation_devis' },
  ];
  const empty = (message: string) => <StatusMessage>{isLoading ? 'Chargement des données…' : notice ? 'Aucune donnée disponible à afficher.' : message}</StatusMessage>;
  const showKpi = (value: number | undefined, format = integer.format) =>
    isLoading || value === undefined ? '—' : format(value);
  const agenda = (
    <Panel title="Agenda des formations" icon={<CalendarDays size={18} />}
      action={<OpenSection onClick={() => onNavigateTo('sessions_groupes')}>Voir le calendrier</OpenSection>}>
      {isLoading || upcoming.length === 0 ? empty('Aucune session en cours ou à venir.') : (
        <ul className="dashboard-list">
          {upcoming.map(session => {
            const date = new Date(`${session.dateDebut}T12:00:00`);
            const hasDate = Number.isFinite(date.getTime());
            return (
              <li key={session.id} className="dashboard-agenda-row">
                <time dateTime={hasDate ? session.dateDebut : undefined} className="dashboard-calendar-date">
                  <span className="text-lg font-semibold tabular-nums">{hasDate ? date.getDate() : '—'}</span>
                  {hasDate && <span className="text-xs text-brand-navy/75">{dateShort.format(date)}</span>}
                </time>
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold leading-snug">{session.intitule}</p>
                  <p className="mt-1 break-words text-sm text-brand-navy/75">{session.dates}</p>
                  {session.lieu && <p className="mt-1 flex items-start gap-1.5 text-sm text-brand-navy/75"><MapPin size={14} className="mt-0.5 shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{session.lieu}</span></p>}
                </div>
                {session.statut === 'En cours' && <span className="dashboard-tag">En cours</span>}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );

  return (
    <div className="forma-dashboard">
      <header className="page-banner dashboard-hero">
        <PageBannerBackground />
        <div className="min-w-0">
          <h1>Tableau de bord</h1>
          <p className="dashboard-greeting">{greeting(authUser)}</p>
        </div>
        <button type="button" onClick={handleRefresh} disabled={refreshing || isLoading} className="dashboard-refresh">
          <RefreshCw size={15} className={refreshing ? 'motion-safe:animate-spin' : undefined} aria-hidden="true" />
          {refreshing ? 'Actualisation…' : 'Actualiser'}
        </button>
      </header>

      {notice && !isLoading && (
        <p role="status" className="dashboard-notice">
          <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" /> {notice}
        </p>
      )}

      <section aria-label="Indicateurs clés" className="dashboard-metrics">
        <Metric label="Montant facturé HT" value={showKpi(kpis.chiffreAffairesFacture, formatAr)}
          detail={kpis.chiffreAffairesEncaisse === undefined || isLoading ? 'Paiements selon les données disponibles' : `${formatAr(kpis.chiffreAffairesEncaisse)} encaissés`}
          icon={<WalletCards size={21} />} action={{ label: 'Voir la facturation', run: () => onNavigateTo('facturation_devis') }} />
        <Metric label="Participants avec pointage" value={showKpi(currentRole === 'Dir.' && !kpis.presenceIndisponible ? kpis.participantsFormes : undefined)}
          detail={isLoading ? 'Chargement des sessions…' : countLabel(kpis.sessionsRealisees, 'session enregistrée', 'sessions enregistrées')}
          icon={<Users size={21} />} action={{ label: 'Voir les sessions', run: () => onNavigateTo('sessions_groupes') }} />
        <Metric label="Taux global de présence" value={showKpi(hasAttendance ? kpis.tauxPresenceMoyen : undefined, v => `${amounts.format(v)} %`)}
          detail={hasAttendance && !isLoading
            ? `${kpis.tauxPresenceMoyen >= PRESENCE_TARGET ? 'Objectif atteint' : 'Sous l’objectif'} · ${PRESENCE_TARGET} %`
            : currentRole !== 'Dir.' ? 'Indicateur réservé à la Direction' : 'Aucun taux de présence disponible'}
          attendance={hasAttendance && !isLoading ? kpis.tauxPresenceMoyen : undefined}
          icon={<CalendarDays size={21} />} action={currentRole === 'Dir.' ? { label: 'Suivre les présences', run: () => onNavigateTo('suivi_presences') } : undefined} />
        <Metric label="Opportunités enregistrées" value={showKpi(kpis.opportunitesDetectees)}
          detail="Répertoriées dans le CRM" icon={<Search size={21} />}
          action={{ label: 'Voir les opportunités', run: () => onNavigateTo('opportunites_crm') }} />
      </section>

      <Panel title="Facturation et encaissements" icon={<WalletCards size={18} />}
        action={<OpenSection onClick={() => onNavigateTo('facturation_devis')}>Voir les factures</OpenSection>}>
        <div className="dashboard-finance-layout">
          <section className="dashboard-finance-summary" aria-labelledby="dashboard-finance-heading">
            <h3 id="dashboard-finance-heading">Encaissements et solde</h3>
            <div
              className="dashboard-collection-ring"
              style={collectedShare === null ? undefined : {
                backgroundImage: `conic-gradient(var(--color-brand-gold) 0 ${collectedShare}%, var(--dashboard-due-color) ${collectedShare}% 100%)`,
              }}
              aria-hidden="true"
            >
              <span><WalletCards size={26} strokeWidth={1.6} /></span>
            </div>
            {collectedShare === null && (
              <p className="dashboard-collection-status" role="status">
                {isLoading ? 'Chargement des encaissements…'
                  : canPlotCollection ? 'Aucun montant à répartir.' : 'Répartition indisponible.'}
              </p>
            )}
            <dl className="dashboard-collection-legend">
              <div className="dashboard-collection-row" data-series="collected">
                <dt>Paiements reçus</dt>
                <dd>{showKpi(collected, formatAr)}</dd>
              </div>
              <div className="dashboard-collection-row" data-series="remaining">
                <dt>Reste à encaisser TTC</dt>
                <dd>{showKpi(remaining, formatAr)}</dd>
              </div>
              <div className="dashboard-collection-row dashboard-collection-total">
                <dt>Facturé HT</dt>
                <dd>{showKpi(kpis.chiffreAffairesFacture, formatAr)}</dd>
              </div>
            </dl>
            {!isLoading && overdueInvoices > 0 && (
              <p className="dashboard-finance-overdue">
                <AlertCircle size={15} aria-hidden="true" />
                {countLabel(overdueInvoices, 'facture en retard', 'factures en retard')}
              </p>
            )}
          </section>
          <section className="dashboard-finance-history" aria-labelledby="dashboard-history-heading">
            <header className="dashboard-finance-chart-header">
              <div>
                <h3 id="dashboard-history-heading">Évolution sur six mois</h3>
                <p className="dashboard-finance-period">
                  {billingHistory[0].period} – {billingHistory[billingHistory.length - 1].period} · En ariary
                </p>
              </div>
            </header>
            {isLoading || !billingHistory.some(month => month.facture !== 0 || month.encaisse !== 0) ? (
              empty('Aucune facture émise ni aucun paiement reçu sur cette période.')
            ) : (
              <>
                <div className="dashboard-finance-legend">
                  <span><span className="bg-brand-navy" aria-hidden="true" /> Facturé HT</span>
                  <span><span className="bg-brand-gold" aria-hidden="true" /> Paiements reçus</span>
                </div>
                <ResponsiveContainer width="100%" height={214} minWidth={0}>
                  <BarChart data={billingHistory} margin={{ top: 6, right: 2, bottom: 0, left: 0 }} accessibilityLayer>
                    <CartesianGrid vertical={false} stroke={NAVY} strokeOpacity={0.12} />
                    <XAxis dataKey="label" tick={{ fill: NAVY, fontSize: 11 }} axisLine={false} tickLine={false} tickMargin={8} interval={0} />
                    <YAxis tickFormatter={value => compact.format(value)} tick={{ fill: NAVY, fontSize: 11 }} axisLine={false} tickLine={false} width={43} />
                    <Tooltip labelFormatter={(_, payload) => payload[0]?.payload?.period ?? ''}
                      formatter={value => typeof value === 'number' ? formatAr(value) : '—'}
                      cursor={{ fill: NAVY, fillOpacity: 0.06 }}
                      contentStyle={{ borderColor: NAVY, borderRadius: 10, color: NAVY, fontSize: 13 }}
                      itemStyle={{ color: NAVY }} />
                    <Bar dataKey="facture" name="Facturé HT" fill={NAVY} radius={[4, 4, 0, 0]} maxBarSize={25} isAnimationActive={false} />
                    <Bar dataKey="encaisse" name="Paiements reçus" fill={GOLD} radius={[4, 4, 0, 0]} maxBarSize={25} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
                <details className="group mt-2 border-t border-brand-navy/12 pt-1">
                  <summary className={`flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md px-1 text-sm font-semibold hover:bg-brand-gold/12 ${focusClass}`}>
                    <ChevronDown size={16} className="shrink-0 motion-safe:transition-transform group-open:rotate-180" aria-hidden="true" />
                    Voir les montants par mois
                  </summary>
                  <div className="overflow-x-auto">
                    <table aria-label="Montants par mois en ariary" className="w-full min-w-64 table-fixed border-collapse text-left text-xs sm:text-sm">
                      <thead className="bg-brand-navy/5">
                        <tr>
                          <th scope="col" className="px-2 py-2">Mois</th>
                          <th scope="col" className="px-2 py-2 text-right">Facturé HT</th>
                          <th scope="col" className="px-2 py-2 text-right">Paiements reçus</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-brand-navy/10">
                        {billingHistory.map(month => (
                          <tr key={month.period}>
                            <th scope="row" className="break-words px-2 py-2 font-medium first-letter:uppercase">{month.period}</th>
                            <td className="break-words px-2 py-2 text-right tabular-nums">{formatAr(month.facture)}</td>
                            <td className="break-words px-2 py-2 text-right tabular-nums">{formatAr(month.encaisse)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </>
            )}
            <p className="dashboard-finance-source">D’après les factures chargées, selon les dates d’émission et de paiement.</p>
          </section>
        </div>
      </Panel>

      <div className={canReadDossiers ? 'dashboard-split' : undefined}>
        {canReadDossiers && (
          <Panel title="Dossiers à faire avancer" icon={<FolderOpen size={18} />}
            description={toAdvance > 0 ? countLabel(toAdvance, 'dossier avec une prochaine étape', 'dossiers avec une prochaine étape') : undefined}
            action={<OpenSection onClick={() => onNavigateTo('dossiers_formation')}>Ouvrir les dossiers</OpenSection>}>
            {!reviewedPipeline
              ? <StatusMessage>{pipeline?.refreshFailed ? 'Impossible de vérifier les étapes des dossiers.' : 'Vérification des étapes des dossiers…'}</StatusMessage>
              : (
                  <>
                    {reviewedPipeline.stages.length > 0 ? (
                      <ul className="dashboard-list">
                        {reviewedPipeline.stages.map(({ key, label, detail, count }) => (
                          <li key={key} className="dashboard-dossier-row">
                            <div className="min-w-0">
                              <p className="break-words text-sm font-semibold">{label}</p>
                              {detail && <p className="mt-0.5 break-words text-sm text-brand-navy/75">{detail}</p>}
                            </div>
                            <span className="dashboard-tag">
                              {countLabel(count, 'dossier')}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : reviewedPipeline.completed > 0 ? (
                      <StatusMessage>Aucune prochaine étape signalée pour les dossiers consultables.</StatusMessage>
                    ) : reviewedPipeline.unavailable === 0 && (
                      <StatusMessage>Aucun dossier actif dans les opportunités chargées.</StatusMessage>
                    )}
                    {reviewedPipeline.completed > 0 && reviewedPipeline.stages.length > 0 && <p className="mt-3 text-sm text-brand-navy/75">{countLabel(reviewedPipeline.completed, 'dossier')} sans étape en attente.</p>}
                    {reviewedPipeline.unavailable > 0 && <p role="status" className="mt-3 text-sm text-brand-navy/80">Étapes indisponibles pour {countLabel(reviewedPipeline.unavailable, 'dossier')}.</p>}
                  </>
                )}
          </Panel>
        )}
        {agenda}
      </div>

      <div className="dashboard-split">
        <Panel title="Opportunités par domaine" icon={<Search size={18} />}
          action={<OpenSection onClick={() => onNavigateTo('opportunites_crm')}>Ouvrir le CRM</OpenSection>}>
          {isLoading || domainTotal === 0 ? empty('Aucune opportunité à répartir par domaine.') : (
            <ul className="space-y-3.5">
              {domainOpportunities.map((domain, index) => (
                <li key={`${domain.domaine}-${index}`}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                    <span className="break-words font-semibold">{domain.domaine}</span>
                    <span className="shrink-0 tabular-nums">{countLabel(domain.nombre, 'opportunité')}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-brand-navy/8" aria-hidden="true">
                    <div className="h-full rounded-full bg-brand-gold" style={{ width: `${domain.nombre / domainTotal * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Documents et relances" icon={<FileText size={18} />}>
          <ul className="divide-y divide-brand-navy/10">
            {documents.map(document => {
              const canOpen = canAccessSection(currentRole, document.section) && (document.section !== 'dossiers_formation' || canReadDossiers);
              const content = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{document.label}</span>
                    <span className="block text-sm text-brand-navy/70">{document.detail}</span>
                  </span>
                  <span className="text-base font-semibold tabular-nums">{showKpi(document.count)}</span>
                  {canOpen && <ChevronRight size={16} className="shrink-0 text-brand-navy/70" aria-hidden="true" />}
                </>
              );
              const row = 'flex w-full items-center gap-3 px-2 py-2.5 text-left';
              return (
                <li key={document.label}>
                  {canOpen ? (
                    <button type="button" className={`${row} rounded-lg transition-colors hover:bg-brand-gold/12 ${focusClass}`}
                      onClick={() => onNavigateTo(document.section)}>
                      {content}
                    </button>
                  ) : <div className={row}>{content}</div>}
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
