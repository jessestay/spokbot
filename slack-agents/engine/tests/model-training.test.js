/**
 * model training (US-FW-094 / US-174, roles build their own weights).
 *
 * Jesse's direction (Dec 9, 2026, 08:15 MST): Spokbot roles should
 * have, as a skillset with tools, the ability to build their own
 * weights and models and train with data given to them when asked.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). This suite is
 * RED until slack-agents/utils/modelTraining.js lands with:
 * TrainingError / registerDataset / listDatasets /
 * configureTrainingJob / startTrainingJob / getTrainingJobStatus /
 * evaluateWeights / registerWeights / findWeights / listWeights /
 * SUPPORTED_METHODS.
 *
 * The module owns records, the explicit-ask gate, the budget, and
 * the provenance chain; the runner (injected) owns the compute.
 * Every test injects its runner/evaluator and a tmp storeDir, so
 * the suite never trains anything real.
 *
 * MT-a no explicit ask, no training (AC1).
 * MT-b an explicit ask starts the job and is recorded on it (AC2).
 * MT-c a user-given dataset registers with measured size + provenance (AC3).
 * MT-d defective dataset registrations are refused by name (AC4).
 * MT-e defective job configurations are refused by name (AC5).
 * MT-f the budget stops an overrunning job (AC6).
 * MT-g a runner failure is a visible failure, never a completion (AC7).
 * MT-h status carries the whole record; unknown job is named (AC8).
 * MT-i unevaluated weights cannot be registered (AC9).
 * MT-j a failed evaluation blocks registration, results stay (AC10).
 * MT-k passing weights register with full provenance (AC11).
 * MT-l any role can find registered weights by name (AC12).
 * MT-m the model-training skill loads via the per-role loader (AC13).
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  TrainingError,
  registerDataset,
  listDatasets,
  configureTrainingJob,
  startTrainingJob,
  getTrainingJobStatus,
  evaluateWeights,
  registerWeights,
  findWeights,
  listWeights,
  SUPPORTED_METHODS,
} = require('../../utils/modelTraining');

const { discoverRoleSkills } = require('../../utils/roleSkills');

function tmpStore() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'model-training-'));
}

function writeDatasetFile(dir, name = 'data.jsonl', lines = 3) {
  const p = path.join(dir, name);
  const body = Array.from({ length: lines }, (_, i) => JSON.stringify({ text: `example ${i}` })).join('\n') + '\n';
  fs.writeFileSync(p, body);
  return { path: p, bytes: Buffer.byteLength(body) };
}

const PROVENANCE = { providedBy: 'jesse', source: 'handed over in chat, Dec 9 2026', note: 'synthetic fixture data' };
const ASK = { by: 'jesse', text: 'Train a model on the data I just gave you.' };

function registerFixtureDataset(storeDir, workDir, name = 'fixture-data') {
  const f = writeDatasetFile(workDir);
  return registerDataset({
    roleId: 'cto', name, sourcePath: f.path, provenance: PROVENANCE, storeDir,
  });
}

function configureFixtureJob(storeDir, datasetId, budget = { maxMinutes: 5 }) {
  return configureTrainingJob({
    roleId: 'cto',
    datasetId,
    baseModel: 'fixture-base-1',
    method: 'lora',
    params: { rank: 16, epochs: 2 },
    budget,
    storeDir,
  });
}

// A runner that "trains" instantly and writes a weights file.
function okRunner(weightsBody = 'FAKE-WEIGHTS') {
  return async (job, { reportProgress }) => {
    reportProgress({ note: 'halfway' });
    const out = path.join(job.storeDir, 'jobs', job.id, 'weights.safetensors');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, weightsBody);
    return { weightsPath: out };
  };
}

describe('modelTraining (US-FW-094 / US-174)', () => {
  test('MT-a: no explicit ask, no training — start refused, job stays configured', async () => {
    const storeDir = tmpStore();
    const ds = registerFixtureDataset(storeDir, tmpStore());
    const job = configureFixtureJob(storeDir, ds.id);
    let ran = false;
    await expect(startTrainingJob({
      jobId: job.id, ask: null, runner: async () => { ran = true; return {}; }, storeDir,
    })).rejects.toMatchObject({ kind: 'no-explicit-ask' });
    await expect(startTrainingJob({
      jobId: job.id, ask: { by: 'jesse', text: '   ' }, runner: async () => { ran = true; return {}; }, storeDir,
    })).rejects.toMatchObject({ kind: 'no-explicit-ask' });
    expect(ran).toBe(false);
    expect(getTrainingJobStatus({ jobId: job.id, storeDir }).status).toBe('configured');
  });

  test('MT-b: an explicit ask starts the job, is recorded on it, and the job completes', async () => {
    const storeDir = tmpStore();
    const ds = registerFixtureDataset(storeDir, tmpStore());
    const job = configureFixtureJob(storeDir, ds.id);
    const done = await startTrainingJob({ jobId: job.id, ask: ASK, runner: okRunner(), storeDir });
    expect(done.status).toBe('completed');
    expect(done.ask).toEqual(ASK);
    expect(done.startedAt).toBeTruthy();
    expect(done.completedAt).toBeTruthy();
    const status = getTrainingJobStatus({ jobId: job.id, storeDir });
    expect(status.status).toBe('completed');
    expect(status.ask).toEqual(ASK);
  });

  test('MT-c: a user-given dataset registers with measured size, format, and full provenance', () => {
    const storeDir = tmpStore();
    const workDir = tmpStore();
    const f = writeDatasetFile(workDir, 'handed-over.jsonl', 4);
    const rec = registerDataset({
      roleId: 'cmo', name: 'voice-notes', sourcePath: f.path, provenance: PROVENANCE, storeDir,
    });
    expect(rec.id).toBeTruthy();
    expect(rec.name).toBe('voice-notes');
    expect(rec.roleId).toBe('cmo');
    expect(rec.sourcePath).toBe(f.path);
    expect(rec.sizeBytes).toBe(f.bytes);
    expect(rec.format).toBe('jsonl');
    expect(rec.provenance).toEqual(PROVENANCE);
    expect(rec.registeredAt).toBeTruthy();
    expect(listDatasets({ storeDir }).map(d => d.name)).toEqual(['voice-notes']);
    expect(listDatasets({ roleId: 'cmo', storeDir })).toHaveLength(1);
    expect(listDatasets({ roleId: 'cto', storeDir })).toEqual([]);
  });

  test('MT-d: defective dataset registrations are refused by name, nothing is recorded', () => {
    const storeDir = tmpStore();
    const workDir = tmpStore();
    const f = writeDatasetFile(workDir);
    const base = { roleId: 'cto', name: 'x', sourcePath: f.path, provenance: PROVENANCE, storeDir };
    expect(() => registerDataset({ ...base, name: '' })).toThrow(TrainingError);
    try { registerDataset({ ...base, name: '' }); throw new Error('no throw'); } catch (e) { expect(e.kind).toBe('missing-name'); }
    try { registerDataset({ ...base, sourcePath: '' }); throw new Error('no throw'); } catch (e) { expect(e.kind).toBe('missing-source-path'); }
    try { registerDataset({ ...base, sourcePath: path.join(workDir, 'nope.jsonl') }); throw new Error('no throw'); } catch (e) { expect(e.kind).toBe('source-not-found'); }
    try { registerDataset({ ...base, provenance: null }); throw new Error('no throw'); } catch (e) { expect(e.kind).toBe('missing-provenance'); }
    try { registerDataset({ ...base, provenance: { providedBy: 'jesse' } }); throw new Error('no throw'); } catch (e) { expect(e.kind).toBe('missing-provenance'); }
    expect(listDatasets({ storeDir })).toEqual([]);
    registerDataset(base);
    try { registerDataset(base); throw new Error('no throw'); } catch (e) { expect(e.kind).toBe('duplicate-dataset'); }
    expect(listDatasets({ storeDir })).toHaveLength(1);
  });

  test('MT-e: defective job configurations are refused by name, nothing is recorded', () => {
    const storeDir = tmpStore();
    const ds = registerFixtureDataset(storeDir, tmpStore());
    const base = {
      roleId: 'cto', datasetId: ds.id, baseModel: 'fixture-base-1', method: 'lora',
      params: {}, budget: { maxMinutes: 5 }, storeDir,
    };
    try { configureTrainingJob({ ...base, datasetId: 'no-such-dataset' }); throw new Error('no throw'); } catch (e) { expect(e.kind).toBe('dataset-not-found'); }
    try { configureTrainingJob({ ...base, method: 'telepathy' }); throw new Error('no throw'); } catch (e) { expect(e.kind).toBe('unsupported-method'); }
    try { configureTrainingJob({ ...base, baseModel: '' }); throw new Error('no throw'); } catch (e) { expect(e.kind).toBe('missing-base-model'); }
    try { configureTrainingJob({ ...base, budget: null }); throw new Error('no throw'); } catch (e) { expect(e.kind).toBe('missing-budget'); }
    try { configureTrainingJob({ ...base, budget: { maxMinutes: 0 } }); throw new Error('no throw'); } catch (e) { expect(e.kind).toBe('missing-budget'); }
    expect(SUPPORTED_METHODS).toEqual(expect.arrayContaining(['lora', 'full-fine-tune', 'merge']));
    const job = configureTrainingJob(base);
    expect(job.status).toBe('configured');
    expect(job.budget).toEqual({ maxMinutes: 5 });
  });

  test('MT-f: the budget stops an overrunning job and its weights cannot be registered', async () => {
    const storeDir = tmpStore();
    const ds = registerFixtureDataset(storeDir, tmpStore());
    const job = configureFixtureJob(storeDir, ds.id, { maxMinutes: 0.001 }); // 60ms
    const slowRunner = async (jobRec, { signal }) => {
      const started = Date.now();
      while (!signal.aborted && Date.now() - started < 5000) {
        await new Promise(r => setTimeout(r, 10));
      }
      if (signal.aborted) throw new Error('aborted');
      return { weightsPath: 'never-written' };
    };
    const stopped = await startTrainingJob({ jobId: job.id, ask: ASK, runner: slowRunner, storeDir });
    expect(stopped.status).toBe('stopped');
    expect(stopped.failure.kind).toBe('budget-exceeded');
    expect(() => registerWeights({ jobId: job.id, name: 'overrun-weights', storeDir }))
      .toThrow(expect.objectContaining({ kind: 'job-not-complete' }));
  }, 15000);

  test('MT-g: a runner failure is failed on record, never completed, and unregistrable', async () => {
    const storeDir = tmpStore();
    const ds = registerFixtureDataset(storeDir, tmpStore());
    const job = configureFixtureJob(storeDir, ds.id);
    const failed = await startTrainingJob({
      jobId: job.id, ask: ASK,
      runner: async () => { throw new Error('CUDA out of memory (fixture)'); },
      storeDir,
    });
    expect(failed.status).toBe('failed');
    expect(failed.failure.message).toContain('CUDA out of memory');
    const status = getTrainingJobStatus({ jobId: job.id, storeDir });
    expect(status.status).toBe('failed');
    expect(status.failure.message).toContain('CUDA out of memory');
    expect(() => registerWeights({ jobId: job.id, name: 'failed-weights', storeDir }))
      .toThrow(expect.objectContaining({ kind: 'job-not-complete' }));
  });

  test('MT-h: status carries the whole record; an unknown job is a named error', async () => {
    const storeDir = tmpStore();
    const ds = registerFixtureDataset(storeDir, tmpStore());
    const job = configureFixtureJob(storeDir, ds.id, { maxMinutes: 30 });
    await startTrainingJob({ jobId: job.id, ask: ASK, runner: okRunner(), storeDir });
    const status = getTrainingJobStatus({ jobId: job.id, storeDir });
    expect(status.status).toBe('completed');
    expect(status.budget).toEqual({ maxMinutes: 30 });
    expect(typeof status.elapsedMinutes).toBe('number');
    expect(status.elapsedMinutes).toBeLessThanOrEqual(30);
    expect(status.ask).toEqual(ASK);
    expect(status.evaluation).toBeNull();
    expect(() => getTrainingJobStatus({ jobId: 'no-such-job', storeDir }))
      .toThrow(expect.objectContaining({ kind: 'job-not-found' }));
  });

  test('MT-i: unevaluated weights cannot be registered', async () => {
    const storeDir = tmpStore();
    const ds = registerFixtureDataset(storeDir, tmpStore());
    const job = configureFixtureJob(storeDir, ds.id);
    await startTrainingJob({ jobId: job.id, ask: ASK, runner: okRunner(), storeDir });
    expect(() => registerWeights({ jobId: job.id, name: 'unevaluated', storeDir }))
      .toThrow(expect.objectContaining({ kind: 'evaluation-missing' }));
    expect(listWeights({ storeDir })).toEqual([]);
  });

  test('MT-j: a failed evaluation blocks registration and the results stay on the job', async () => {
    const storeDir = tmpStore();
    const ds = registerFixtureDataset(storeDir, tmpStore());
    const job = configureFixtureJob(storeDir, ds.id);
    await startTrainingJob({ jobId: job.id, ask: ASK, runner: okRunner(), storeDir });
    const cases = [
      { name: 'greets', prompt: 'Say hello', expect: 'hello' },
      { name: 'adds', prompt: '2+2?', expect: '4' },
    ];
    const evaluator = async (c) => ({ passed: c.name === 'greets', detail: `fixture verdict for ${c.name}` });
    const evaluation = await evaluateWeights({ jobId: job.id, cases, evaluator, storeDir });
    expect(evaluation.status).toBe('failed');
    expect(evaluation.cases).toHaveLength(2);
    expect(evaluation.cases[1]).toMatchObject({ name: 'adds', passed: false });
    expect(() => registerWeights({ jobId: job.id, name: 'failed-eval', storeDir }))
      .toThrow(expect.objectContaining({ kind: 'evaluation-failed' }));
    const status = getTrainingJobStatus({ jobId: job.id, storeDir });
    expect(status.evaluation.status).toBe('failed');
    expect(status.evaluation.cases).toHaveLength(2);
    expect(listWeights({ storeDir })).toEqual([]);
  });

  test('MT-k: passing weights register with the full provenance chain snapshotted in', async () => {
    const storeDir = tmpStore();
    const ds = registerFixtureDataset(storeDir, tmpStore());
    const job = configureFixtureJob(storeDir, ds.id);
    const done = await startTrainingJob({ jobId: job.id, ask: ASK, runner: okRunner(), storeDir });
    const evaluation = await evaluateWeights({
      jobId: job.id,
      cases: [{ name: 'greets', prompt: 'Say hello', expect: 'hello' }],
      evaluator: async () => ({ passed: true, detail: 'said hello' }),
      storeDir,
    });
    expect(evaluation.status).toBe('passed');
    const artifact = registerWeights({ jobId: job.id, name: 'greeter-v1', storeDir });
    expect(artifact.name).toBe('greeter-v1');
    expect(artifact.path).toBe(done.weightsPath);
    expect(artifact.jobId).toBe(job.id);
    expect(artifact.roleId).toBe('cto');
    expect(artifact.baseModel).toBe('fixture-base-1');
    expect(artifact.method).toBe('lora');
    expect(artifact.params).toEqual({ rank: 16, epochs: 2 });
    expect(artifact.datasetId).toBe(ds.id);
    expect(artifact.datasetProvenance).toEqual(PROVENANCE);
    expect(artifact.evaluation.status).toBe('passed');
    expect(artifact.createdAt).toBeTruthy();
    expect(() => registerWeights({ jobId: job.id, name: 'greeter-v1', storeDir }))
      .toThrow(expect.objectContaining({ kind: 'duplicate-weights' }));
  });

  test('MT-l: any role can find registered weights by name; an unknown name is a named error', async () => {
    const storeDir = tmpStore();
    const ds = registerFixtureDataset(storeDir, tmpStore());
    const job = configureFixtureJob(storeDir, ds.id);
    await startTrainingJob({ jobId: job.id, ask: ASK, runner: okRunner(), storeDir });
    await evaluateWeights({
      jobId: job.id,
      cases: [{ name: 'greets', prompt: 'Say hello', expect: 'hello' }],
      evaluator: async () => ({ passed: true, detail: 'ok' }),
      storeDir,
    });
    registerWeights({ jobId: job.id, name: 'greeter-v1', storeDir });
    const found = findWeights({ name: 'greeter-v1', storeDir });
    expect(found.name).toBe('greeter-v1');
    expect(found.datasetProvenance).toEqual(PROVENANCE);
    expect(listWeights({ storeDir }).map(w => w.name)).toEqual(['greeter-v1']);
    expect(() => findWeights({ name: 'never-registered', storeDir }))
      .toThrow(expect.objectContaining({ kind: 'weights-not-found' }));
  });

  test('MT-m: the model-training skill loads through the per-role skills loader', () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'role-home-'));
    const dir = path.join(home, 'skills', 'model-training');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'SKILL.md'),
      '---\nname: model-training\ndescription: Build my own weights and models: register user-given datasets, run budgeted training jobs on an explicit ask, evaluate, and register weights with provenance.\n---\n\n# Model Training\n\nRegister, configure, ask, run, evaluate, register.\n');
    const out = discoverRoleSkills({ homeDir: home });
    expect(out.errors).toEqual([]);
    expect(out.skills.map(s => s.name)).toEqual(['model-training']);
  });
});
