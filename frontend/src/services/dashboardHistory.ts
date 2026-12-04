import type { DevisFacture } from '../types';

interface BillingMonth {
  label: string;
  period: string;
  facture: number;
  encaisse: number;
}

const shortMonth = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
const fullMonth = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const monthKey = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}`;

function billedMonth(date: string): string | undefined {
  const iso = /^(\d{4})-(\d{2})-\d{2}(?:$|T)/.exec(date);
  // Les dates d’émission affichées dans le client arrivent déjà au format fr-FR.
  const local = /^\d{1,2}\/(\d{1,2})\/(\d{4})$/.exec(date);
  if (iso) return monthKey(Number(iso[1]), Number(iso[2]));
  if (local) return monthKey(Number(local[2]), Number(local[1]));
}

export function buildBillingHistory(invoices: readonly DevisFacture[], now: Date): BillingMonth[] {
  const months = new Map<string, BillingMonth>();
  for (let offset = 5; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    months.set(monthKey(date.getFullYear(), date.getMonth() + 1), {
      label: shortMonth.format(date),
      period: fullMonth.format(date),
      facture: 0,
      encaisse: 0,
    });
  }

  for (const invoice of invoices) {
    if (invoice.type !== 'Facture' || invoice.statut === 'Brouillon' || invoice.statut === 'Annulée') continue;
    const issueMonth = months.get(billedMonth(invoice.dateEmission) ?? '');
    if (issueMonth && Number.isFinite(invoice.montantHT)) issueMonth.facture += invoice.montantHT;
    for (const payment of invoice.paiements ?? []) {
      const paymentMonth = months.get(billedMonth(payment.date) ?? '');
      if (paymentMonth && Number.isFinite(payment.montant)) paymentMonth.encaisse += payment.montant;
    }
  }

  return [...months.values()];
}
