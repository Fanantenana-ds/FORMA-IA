import React from 'react';

const STEPS = [
  { n: '01', title: 'Veille et TDR', text: 'Repérer une opportunité, consulter ses références et préparer le cahier des charges.' },
  { n: '02', title: 'Offre technique et financière', text: 'Construire une proposition adaptée, puis la soumettre à la revue métier.' },
  { n: '03', title: 'Budget et emploi du temps', text: 'Organiser les coûts et les séances avant le démarrage de la formation.' },
  { n: '04', title: 'Supports et RAG', text: 'Indexer les documents et interroger leur contenu avec des références consultables.' },
  { n: '05', title: 'Formation et attestations', text: 'Suivre la session, analyser les évaluations et préparer les attestations pour validation.' },
  { n: '06', title: 'Facturation et pilotage', text: 'Préparer les factures et relances, puis consulter les indicateurs disponibles.' },
];

export const HowItWorksSection: React.FC = () => (
  <section id="how-it-works" className="py-24 bg-brand-canvas relative">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="text-center max-w-3xl mx-auto mb-16">
        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-brand-gold/15 text-brand-navy text-xs font-bold uppercase tracking-wider mb-3">
          Parcours métier
        </div>
        <h2 className="text-3xl sm:text-4xl font-extrabold text-brand-darkNavy">Du besoin de formation à son suivi</h2>
        <p className="mt-3 text-base text-gray-600">
          Six étapes relient la veille marché, la préparation, la réalisation de la formation et son suivi administratif.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 relative">
        {STEPS.map((s) => (
          <article key={s.n} className="relative rounded-2xl border border-slate-200/80 bg-brand-surface p-6
            transition-[border-color,rotate] duration-200 hover:border-brand-gold/50
            motion-safe:pointer-fine:hover:-rotate-1">
            <div className="mb-3 flex size-10 items-center justify-center rounded-xl bg-brand-navy text-sm font-extrabold tabular-nums text-brand-gold">
              {s.n}
            </div>
            <h3 className="text-base font-bold text-brand-darkNavy mb-2">{s.title}</h3>
            <p className="text-sm text-slate-600 leading-relaxed">{s.text}</p>
          </article>
        ))}
      </div>
    </div>
  </section>
);
