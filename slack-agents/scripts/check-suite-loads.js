// scripts/check-suite-loads.js — suite-load census guard.
//
// Why this exists (diagnosis, Dec 15, 2026): 37 jest suites in this
// package fail at LOAD time with "Cannot find module" because they
// are tests-first suites whose utils modules were never built. The
// failures stayed invisible for days because (a) no CI job runs this
// jest suite, (b) the build-gates checker runs node --test for this
// project and never reaches jest, and (c) day-to-day verification
// runs named per-story batches, so suites outside the batch are
// never loaded at all. Jest itself fails loudly when run in full;
// nothing ran it in full.
//
// This guard makes the load-failure census explicit and ratcheted:
// it scans every *.test.js under any tests/ directory for relative
// require() specifiers and verifies each one resolves. Unresolved
// modules that are part of the known tests-first backlog are listed
// in suite-load-baseline.json. The check FAILS when:
//   - a suite requires a module that does not resolve AND is not in
//     the baseline (a NEW load breakage), or
//   - a baseline entry now resolves (the module landed; the baseline
//     must shrink — run with --write-baseline after building it).
//
// Usage:
//   node scripts/check-suite-loads.js                  check
//   node scripts/check-suite-loads.js --write-baseline regenerate baseline
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BASELINE_PATH = path.join(__dirname, 'suite-load-baseline.json');
const EXTENSIONS = ['', '.js', '.json', '.mjs', '/index.js', '/index.json', '/index.mjs'];

function* walkTestFiles(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walkTestFiles(full);
    else if (entry.name.endsWith('.test.js') && full.includes(`${path.sep}tests${path.sep}`)) yield full;
  }
}

function resolves(fromFile, specifier) {
  const base = path.resolve(path.dirname(fromFile), specifier);
  return EXTENSIONS.some((ext) => fs.existsSync(base + ext) && fs.statSync(base + ext).isFile());
}

function missingTarget(fromFile, specifier) {
  const base = path.resolve(path.dirname(fromFile), specifier);
  const withExt = path.extname(base) ? base : `${base}.js`;
  return path.relative(ROOT, withExt).split(path.sep).join('/');
}

function census() {
  const missing = new Map(); // module path -> [test files]
  for (const file of walkTestFiles(ROOT)) {
    const text = fs.readFileSync(file, 'utf8');
    const requireRe = /require\(\s*['"](\.[^'"]*)['"]\s*\)/g;
    let m;
    while ((m = requireRe.exec(text)) !== null) {
      if (!resolves(file, m[1])) {
        const target = missingTarget(file, m[1]);
        if (!missing.has(target)) missing.set(target, []);
        missing.get(target).push(path.relative(ROOT, file).split(path.sep).join('/'));
      }
    }
  }
  return missing;
}

function main() {
  const missing = census();
  const missingList = [...missing.keys()].sort();

  if (process.argv.includes('--write-baseline')) {
    fs.writeFileSync(BASELINE_PATH, `${JSON.stringify({ knownMissingModules: missingList }, null, 2)}\n`);
    console.log(`baseline written: ${missingList.length} known-missing module(s)`);
    return 0;
  }

  let baseline = [];
  if (fs.existsSync(BASELINE_PATH)) {
    baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8')).knownMissingModules || [];
  }
  const baselineSet = new Set(baseline);
  const newBreakage = missingList.filter((x) => !baselineSet.has(x));
  const landed = baseline.filter((x) => !missing.has(x));

  console.log(`suite-load census: ${missingList.length} module(s) unresolved across ${[...missing.values()].reduce((n, a) => n + a.length, 0)} require(s); baseline knows ${baseline.length}`);
  let failed = false;
  if (newBreakage.length) {
    failed = true;
    console.log('NEW LOAD BREAKAGE (not in baseline):');
    for (const mod of newBreakage) console.log(`  ${mod}  <- required by ${missing.get(mod).join(', ')}`);
  }
  if (landed.length) {
    failed = true;
    console.log('BASELINE STALE (module now resolves; regenerate the baseline):');
    for (const mod of landed) console.log(`  ${mod}`);
  }
  if (!failed) console.log('OK: no new suite load breakage.');
  return failed ? 1 : 0;
}

process.exit(main());
