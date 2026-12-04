import React, { useState } from 'react';
import {
  LayoutDashboard,
  Search,
  GraduationCap,
  Award,
  CalendarDays,
  UserCheck,
  ReceiptText,
  Zap,
  LogOut,
  BrainCircuit,
  UserCog,
  X,
  Workflow,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Settings2,
} from 'lucide-react';
import { MenuSection, UserRole, AuthUser, ROLE_LABELS, canAccessSection } from '../types';

interface SidebarProps {
  currentSection: MenuSection;
  onSelectSection: (section: MenuSection) => void;
  isOpen: boolean;
  onClose: () => void;
  currentRole: UserRole;
  authUser?: AuthUser | null;
  onOpenAuthModal?: (mode?: 'login' | 'register') => void;
  onLogout?: () => void;
  pendingReviewCount?: number;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

const PIPELINE_STEPS: { id: MenuSection; label: string; icon: React.ReactNode }[] = [
  { id: 'tableau_de_bord',   label: 'Tableau de bord',           icon: <LayoutDashboard size={18} /> },
  { id: 'veille_marche',     label: 'Veille & Détection',         icon: <Search size={18} /> },
  { id: 'opportunites_crm',  label: 'Opportunités · TDR · Offres',icon: <Zap size={18} /> },
  { id: 'dossiers_formation',label: 'Dossiers de formation',      icon: <Workflow size={18} /> },
  { id: 'formateurs_staff',  label: 'Formateurs & Staff',         icon: <GraduationCap size={18} /> },
  { id: 'sessions_groupes',  label: 'Sessions & Présences',       icon: <CalendarDays size={18} /> },
  { id: 'espace_ia',         label: 'Espace IA · Validations',    icon: <BrainCircuit size={18} /> },
  { id: 'facturation_devis', label: 'Facturation & Devis',        icon: <ReceiptText size={18} /> },
];

const ADMIN_STEPS: { id: MenuSection; label: string; icon: React.ReactNode }[] = [
  { id: 'suivi_presences',       label: 'Suivi des présences',    icon: <UserCheck size={18} /> },
  { id: 'evaluation_competences',label: 'Évaluation Compétences', icon: <Award size={18} /> },
  { id: 'gestion_utilisateurs',  label: 'Gestion utilisateurs',   icon: <UserCog size={18} /> },
];

export const Sidebar: React.FC<SidebarProps> = ({
  currentSection,
  onSelectSection,
  isOpen,
  onClose,
  currentRole,
  authUser,
  onLogout,
  pendingReviewCount = 0,
  collapsed = false,
  onToggleCollapse,
}) => {
  const [adminOpen, setAdminOpen] = useState(false);

  const navBtn = (
    id: MenuSection,
    label: string,
    icon: React.ReactNode,
    badge?: string,
    urgent = false,
  ) => {
    if (!canAccessSection(currentRole, id)) return null;
    const isActive = currentSection === id;
    return (
      <button
        key={id}
        type="button"
        aria-label={collapsed ? label : undefined}
        title={collapsed ? label : undefined}
        onClick={() => { onSelectSection(id); onClose(); }}
        aria-current={isActive ? 'page' : undefined}
        className={`group w-full flex items-center gap-3 rounded-xl transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-1 focus-visible:ring-offset-brand-darkNavy
          ${collapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2.5'}
          ${isActive
            ? 'bg-gradient-to-r from-brand-gold to-amber-400 text-brand-darkNavy shadow-lg shadow-brand-gold/25 font-semibold'
            : 'text-slate-400 hover:text-white hover:bg-white/8'
          }`}
      >
        {/* icon */}
        <span className={`shrink-0 transition-colors ${isActive ? 'text-brand-darkNavy' : 'text-slate-400 group-hover:text-white'}`}>
          {icon}
        </span>

        {/* label */}
        {!collapsed && (
          <span className="min-w-0 flex-1 text-left text-sm leading-tight">{label}</span>
        )}

        {/* badge */}
        {!collapsed && badge && (
          <span className={`shrink-0 text-[10px] px-1.5 py-0.5 rounded-md font-bold tracking-wide
            ${urgent
              ? (isActive ? 'bg-brand-darkNavy/20 text-brand-darkNavy' : 'bg-red-500 text-white animate-pulse')
              : (isActive ? 'bg-brand-darkNavy/15 text-brand-darkNavy' : 'bg-white/10 text-slate-300')
            }`}
          >
            {badge}
          </span>
        )}

        {/* dot badge when collapsed + urgent */}
        {collapsed && urgent && badge && (
          <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-red-500 ring-2 ring-brand-darkNavy" />
        )}
      </button>
    );
  };

  const pipelineItems = PIPELINE_STEPS.filter(s => canAccessSection(currentRole, s.id));
  const adminItems = ADMIN_STEPS.filter(s => canAccessSection(currentRole, s.id));
  const initials = authUser?.nom.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase() || '?';

  return (
    <aside
      id="primary-navigation"
      aria-label="Navigation principale"
      aria-hidden={!isOpen}
      inert={!isOpen}
      className={`fixed inset-y-0 left-0 z-40 flex h-[100dvh] shrink-0 select-none flex-col
        border-r border-white/[0.06] bg-brand-darkNavy text-white shadow-2xl
        transition-all duration-300 ease-in-out
        md:sticky md:top-0 md:z-30 md:translate-x-0 md:shadow-none
        ${isOpen ? 'translate-x-0' : '-translate-x-full'}
        ${collapsed ? 'w-[68px]' : 'w-[260px]'}
      `}
    >
      {/* ── Header ── */}
      <div className={`relative shrink-0 border-b border-white/10 py-4 ${collapsed ? 'px-2' : 'px-4'}`}>
        <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-3'}`}>
          <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-white p-1 ring-1 ring-brand-gold/40">
            <img src="/logo_altiora_prest.png" alt="ALTIORA PREST" className="h-full w-full object-contain" />
          </div>

          {!collapsed && (
            <h1 className="min-w-0 flex-1 text-[23px] font-extrabold leading-none tracking-tight">
              <span className="text-white">FORMA</span><span className="text-brand-gold">-IA</span>
            </h1>
          )}

          {/* Fermer mobile */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le menu"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors md:hidden"
          >
            <X size={17} />
          </button>
        </div>

        {/* Bouton réduction desktop */}
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Développer la barre latérale' : 'Réduire la barre latérale'}
            title={collapsed ? 'Développer la barre latérale' : 'Réduire la barre latérale'}
            className="absolute -right-3.5 top-1/2 hidden size-7 -translate-y-1/2 items-center justify-center
              rounded-full border border-brand-gold/45 bg-brand-darkNavy text-brand-gold shadow-md transition-colors
              hover:bg-brand-gold hover:text-brand-darkNavy focus-visible:outline-2 focus-visible:outline-brand-gold md:flex"
          >
            {collapsed ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
          </button>
        )}
      </div>

      {/* ── Navigation ── */}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3 custom-scrollbar">

        {/* Label section */}
        {!collapsed && (
          <div className="mb-2 px-2">
            <span className="text-[10px] font-bold tracking-[0.12em] uppercase text-slate-400">
              Pipeline formation
            </span>
          </div>
        )}

        {/* Entrées pipeline */}
        <div className="space-y-0.5">
          {pipelineItems.map((step) => {
            const urgent = step.id === 'espace_ia' && pendingReviewCount > 0;
            const badge = urgent ? `${pendingReviewCount} à valider` : undefined;
            return (
              <div key={step.id} className="relative">
                {navBtn(step.id, step.label, step.icon, badge, urgent)}
              </div>
            );
          })}
        </div>

        {/* Section admin secondaire */}
        {adminItems.length > 0 && (
          <div className="mt-4">
            {!collapsed ? (
              <>
                <button
                  type="button"
                  onClick={() => setAdminOpen(o => !o)}
                  aria-expanded={adminOpen}
                  aria-controls="sidebar-admin-links"
                  className="flex w-full items-center gap-3 rounded-xl bg-white/5
                    px-3 py-2.5 text-left text-white transition-colors hover:bg-white/10
                    focus-visible:outline-2 focus-visible:outline-brand-gold"
                >
                  <Settings2 size={17} className="shrink-0 text-brand-gold" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-tight">Administration</span>
                    <span className="block text-[11px] text-slate-300">
                      {adminItems.length} {adminItems.length === 1 ? 'rubrique' : 'rubriques'}
                    </span>
                  </span>
                  <ChevronDown size={17} aria-hidden="true"
                    className={`shrink-0 text-brand-gold motion-safe:transition-transform ${adminOpen ? 'rotate-180' : ''}`} />
                </button>
                <div id="sidebar-admin-links" hidden={!adminOpen} className="mt-1 space-y-0.5 pl-2">
                  {adminItems.map(s => navBtn(s.id, s.label, s.icon))}
                </div>
              </>
            ) : (
              <div className="mt-2 pt-2 border-t border-white/[0.07] space-y-0.5">
                {adminItems.map(s =>
                  canAccessSection(currentRole, s.id)
                    ? navBtn(s.id, s.label, s.icon)
                    : null
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Pied de page ── */}
      {onLogout && (
        <div className="shrink-0 space-y-1.5 border-t border-white/10 bg-black/15 p-2">
          {authUser && !collapsed && (
            <div className="flex items-center gap-2.5 rounded-xl bg-white/5 px-3 py-2.5" title={authUser.nom}>
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-gold/15 text-xs font-bold text-brand-gold" aria-hidden="true">
                {initials}
              </span>
              <div className="min-w-0">
                <div className="truncate text-xs font-bold leading-tight text-white">{authUser.nom}</div>
                <div className="text-[11px] text-slate-300">{ROLE_LABELS[currentRole]}</div>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={onLogout}
            aria-label={collapsed ? 'Se déconnecter' : undefined}
            title={collapsed ? 'Se déconnecter' : undefined}
            className={`flex w-full items-center rounded-xl border border-white/10 px-3 py-2.5 text-xs font-semibold text-slate-200
              transition-colors hover:border-brand-error/40 hover:bg-brand-error/10 hover:text-red-200
              focus-visible:outline-2 focus-visible:outline-brand-gold
              ${collapsed ? 'justify-center' : 'justify-between gap-3'}`}
          >
            {!collapsed && <span>Se déconnecter</span>}
            <LogOut size={15} />
          </button>
        </div>
      )}
    </aside>
  );
};
