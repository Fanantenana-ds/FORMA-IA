const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const { buildSync } = require('esbuild');

const bundle = buildSync({
  entryPoints: [path.join(__dirname, '../src/services/dashboardHistory.ts')],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
}).outputFiles[0].text;
const exported = { exports: {} };
vm.runInNewContext(bundle, { module: exported });
const { buildBillingHistory } = exported.exports;

const invoice = (overrides = {}) => ({
  type: 'Facture',
  statut: 'Payé',
  dateEmission: '31/12/2026',
  montantHT: 1000,
  paiements: [{ montant: 1200, date: '2027-01-02' }],
  ...overrides,
});
const january = new Date(2027, 0, 10);

test('sépare le mois d’émission du mois de paiement, même au changement d’année', () => {
  const history = buildBillingHistory([
    invoice(),
    invoice({ dateEmission: '2026-05-15', paiements: [{ montant: 200, date: '2027-01-03' }] }),
  ], january);
  assert.equal(history.length, 6);
  assert.equal(history[4].period, 'décembre 2026');
  assert.equal(history[4].facture, 1000);
  assert.equal(history[4].encaisse, 0);
  assert.equal(history[5].period, 'janvier 2027');
  assert.equal(history[5].facture, 0);
  assert.equal(history[5].encaisse, 1400);
});

test('écarte les devis, les brouillons, les annulations et les dates absentes', () => {
  const history = buildBillingHistory([
    invoice({ type: 'Devis' }),
    invoice({ statut: 'Brouillon' }),
    invoice({ statut: 'Annulée' }),
    invoice({ dateEmission: '', paiements: [{ montant: 1200, date: '' }] }),
  ], january);
  assert.ok(history.every(month => month.facture === 0 && month.encaisse === 0));
});
