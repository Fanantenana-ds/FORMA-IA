const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const { buildSync } = require('esbuild');

const bundle = buildSync({
  stdin: {
    contents: "export { apiService } from './src/services/api'; export { getDossierProgress } from './src/services/dossierSteps';",
    resolveDir: path.join(__dirname, '..'),
  },
  define: { 'import.meta.env': '{"DEV":true}' },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
}).outputFiles[0].text;

function loadPipeline(fetch) {
  const module = { exports: {} };
  vm.runInNewContext(bundle, {
    module, URL, URLSearchParams, Headers, FormData, AbortController, queueMicrotask, setTimeout, clearTimeout, fetch,
  });
  return module.exports;
}

const dossierId = 'opportunite-enregistree';
const keys = [
  'opportunite', 'tdr', 'offre_technique', 'offre_financiere', 'preparation', 'formateur',
  'session', 'participants', 'supports', 'seances', 'attestations', 'facturation',
];

const dossierEtat = (etats, next, extra = {}) => ({
  opportunite_id: dossierId,
  etapes: keys.map(cle => ({ cle, titre: cle, etat: etats[cle] ?? 'future' })),
  prochaine_action: next ? { cle: next } : null,
  ...extra,
});

test('une session déjà planifiée ne rend pas une phase ultérieure verte', () => {
  const { getDossierProgress } = loadPipeline();
  const steps = getDossierProgress(dossierEtat({ opportunite: 'done', tdr: 'pending', session: 'done' }, 'tdr'));
  assert.deepEqual(Array.from(steps.filter(step => step.done), step => step.label), ['Marché accepté']);
  assert.equal(steps.find(step => step.active).label, 'TDR validé');
  assert.ok(getDossierProgress(null).every(step => !step.done && !step.active));
  assert.ok(getDossierProgress(dossierEtat({}, null, { statut_opportunite: 'ARCHIVEE' }))
    .every(step => !step.done && !step.active));
});

test('les supports indexés sont cochés même si les inscriptions restent à faire', () => {
  const { getDossierProgress } = loadPipeline();
  const before = dossierEtat({ opportunite: 'done', participants: 'pending', supports: 'pending' }, 'participants');
  const after = dossierEtat({ opportunite: 'done', participants: 'pending', supports: 'done' }, 'participants');
  assert.equal(getDossierProgress(before).find(step => step.label === 'Supports RAG').done, false);
  assert.deepEqual(Array.from(getDossierProgress(after).filter(step => step.done), step => step.label),
    ['Marché accepté', 'Supports RAG']);
});

test('une facture encaissée reste confirmée si les attestations sont à faire', () => {
  const { getDossierProgress } = loadPipeline();
  const etats = Object.fromEntries(keys.map(key => [key, key === 'attestations' ? 'pending' : 'done']));
  const steps = getDossierProgress(dossierEtat(etats, 'attestations'));
  assert.equal(steps.find(step => step.active).label, 'Attestations');
  assert.equal(steps.find(step => step.label === 'Facturation').done, true);
});

test('la veille accepte le marché et la synchronisation du TDR relit son avancement', async () => {
  let accepted = false;
  let valid = false;
  let syncWillPersist = false;
  const respond = (data, status = 200) => Response.json(data, { status });
  const { apiService, getDossierProgress } = loadPipeline(async (url, init) => {
    const route = url.replace('/api/v1', '');
    if (init.method === 'POST' && route === '/opportunites') {
      accepted = true;
      return respond({ id: dossierId, objet: 'Formation en gestion', statut: 'EN_ATTENTE' }, 201);
    }
    if (init.method === 'POST' && route === '/sessions') {
      const body = JSON.parse(init.body);
      assert.equal(body.opportunite_id, dossierId);
      return respond({ ...body, id: 'session-planifiee' }, 201);
    }
    if (init.method === 'POST' && route === '/ia/tdr/reviews/tdr-1/approve') return respond({ success: true });
    if (init.method === 'POST' && route === '/ia/tdr/synchroniser') {
      assert.equal(JSON.parse(init.body).opportunite_id, dossierId);
      valid = syncWillPersist;
      return respond({ success: valid });
    }
    if (route === `/dossiers/${dossierId}/etat` && accepted) {
      return respond(dossierEtat({
        opportunite: 'done', tdr: valid ? 'done' : 'pending', session: 'done', offre_technique: 'pending',
      }, valid ? 'offre_technique' : 'tdr'));
    }
    throw new Error(`Appel inattendu : ${route}`);
  });

  const market = await apiService.acceptMarket({ titre: 'Formation en gestion', categorie: 'Autre' });
  assert.equal(market.opportunity.id, dossierId);
  assert.equal(market.session.opportuniteId, dossierId);

  const before = getDossierProgress(await apiService.getDossierEtat(market.opportunity.id));
  assert.deepEqual(Array.from(before.filter(step => step.done), step => step.label), ['Marché accepté']);
  assert.equal(before.find(step => step.active).label, 'TDR validé');

  const updates = [];
  const unsubscribe = apiService.onDossierChange(() => updates.push(apiService.getDossierEtat(dossierId)));
  await apiService.approveTdr('tdr-1', 'Validé');
  assert.equal(updates.length, 0);

  await apiService.syncTdr('tdr-1', dossierId);
  const failedSync = getDossierProgress(await updates[0]);
  assert.equal(failedSync.find(step => step.active).label, 'TDR validé');

  syncWillPersist = true;
  await apiService.syncTdr('tdr-1', dossierId);
  const synchronized = getDossierProgress(await updates[1]);
  assert.deepEqual(Array.from(synchronized.filter(step => step.done), step => step.label), ['Marché accepté', 'TDR validé']);
  assert.equal(synchronized.find(step => step.active).label, 'Offre technique');
  unsubscribe();
});

test('les validations des deux offres précèdent leur enregistrement commun', async () => {
  const { apiService, getDossierProgress } = loadPipeline(async (url, init) => {
    assert.equal(init.method, 'POST');
    assert.equal(url, '/api/v1/ia/offres/reviews/technique-1/approve');
    return Response.json({ success: true });
  });
  let updates = 0;
  const unsubscribe = apiService.onDossierChange(() => { updates += 1; });
  await apiService.approveOfferReview('technique-1');
  assert.equal(updates, 1);
  unsubscribe();

  const beforeSaving = dossierEtat({
    opportunite: 'done', tdr: 'done', offre_technique: 'pending', offre_financiere: 'pending',
  }, 'offre_technique');
  assert.equal(getDossierProgress(beforeSaving).find(step => step.active).label, 'Offre technique');
  assert.equal(getDossierProgress(beforeSaving, { technique: true }).find(step => step.active).label, 'Offre financière');
  const approved = getDossierProgress(beforeSaving, { technique: true, financiere: true });
  assert.deepEqual(Array.from(approved.filter(step => step.done), step => step.label),
    ['Marché accepté', 'TDR validé', 'Offre technique', 'Offre financière']);
  assert.equal(approved.find(step => step.active).label, 'Enregistrement de l’offre');

  const afterSaving = dossierEtat({
    opportunite: 'done', tdr: 'done', offre_technique: 'done', offre_financiere: 'done', preparation: 'pending',
  }, 'preparation');
  assert.equal(getDossierProgress(afterSaving).find(step => step.active).label, 'Budget et planning');
});
