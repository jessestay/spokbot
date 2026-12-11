// configurable-data-points.test.js — US-FW-064 (registry US-144):
// an operator defines the data points the crew tracks in
// configuration (name, source type, collection route, series),
// and the crew's reporting renders each point as measured or
// as a named gap — never a silent zero.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/dataPointRegistry.js, does NOT exist yet —
// this suite is RED until it lands and the reporting path
// consults it.
//
// Origin: Jesse's direction, 2026-11-30 — "in spokbot you
// should be able to configure adding all these data points,
// eventually." "These data points" are the full-lifecycle
// tracking built by hand the same day (attention -> signup ->
// email engagement -> checkout -> purchase, per product and
// platform; spec in the income-growth-engine goal's
// lifecycle-tracking-spec.md). That system's honesty rule is
// pinned here: a chain link is MEASURED or it is a NAMED GAP —
// Gumroad's API exposes sales but no views, so product views
// are a permanent gap in that system, never a 0.
//
// The contract pinned here (all pure / in-memory; no network):
//  - validateDataPointDefinition(def) -> { ok, errors }:
//      id, name, sourceType ('connector'|'api'|'database'|
//      'file'|'manual'), route, series are required; every
//      missing/invalid field is named in errors
//  - a definition may declare instrumentable: false with a
//    gapReason — a standing named gap in every report
//  - resolveDataPoints(config) -> { points, rejected }:
//      computed from configuration alone; a saved change
//      governs the NEXT resolution (US-FW-053 doctrine)
//  - buildTrackingReport({ config, readings })
//      -> { points, gaps, text }: measured entries carry
//         value/at/source/series; failed or missing readings
//         are gaps with reasons; a true 0 is measured
//  - buildChainView({ config, readings, chain })
//      -> { stages, text }: chain order preserved, each stage
//         measured or a named gap
//  - missing config -> TypeError; empty config -> honest
//    empty report
'use strict';

const {
  validateDataPointDefinition,
  resolveDataPoints,
  buildTrackingReport,
  buildChainView,
} = require('../../utils/dataPointRegistry');

const SIGNUP_POINT = {
  id: 'freelesson-signups',
  name: 'Free-lesson signups',
  sourceType: 'database',
  route: 'FluentCRM subscribers carrying the freelesson tag',
  series: 'funnel-signups-cumulative',
};
const CHECKOUT_POINT = {
  id: 'enroll-checkouts',
  name: 'Enroll-page checkouts begun',
  sourceType: 'api',
  route: 'GA4 begin_checkout events on the enroll page',
  series: 'funnel-checkouts-cumulative',
};
const GUMROAD_VIEWS_POINT = {
  id: 'gumroad-product-views',
  name: 'Gumroad product views',
  sourceType: 'api',
  route: 'Gumroad API product views',
  series: 'gumroad-views',
  instrumentable: false,
  gapReason: 'The Gumroad API exposes sales and payouts but no views or analytics; views are not instrumentable.',
};

function configWith(...points) {
  return { dataPoints: points };
}

describe('dataPointRegistry — configurable data points for crew tracking (US-144)', () => {
  test('DP-a a complete definition validates clean', () => {
    const v = validateDataPointDefinition(SIGNUP_POINT);
    expect(v.ok).toBe(true);
    expect(v.errors).toEqual([]);
  });

  test('DP-b an incomplete definition fails validation naming each missing or invalid field, and is not tracked', () => {
    const v = validateDataPointDefinition({ id: 'half-defined', sourceType: 'smoke-signal' });
    expect(v.ok).toBe(false);
    expect(v.errors.join(' ')).toMatch(/name/);
    expect(v.errors.join(' ')).toMatch(/route/);
    expect(v.errors.join(' ')).toMatch(/series/);
    expect(v.errors.join(' ')).toMatch(/sourceType/);
    const { points, rejected } = resolveDataPoints(configWith({ id: 'half-defined', sourceType: 'smoke-signal' }, SIGNUP_POINT));
    expect(points.map(p => p.id)).toEqual(['freelesson-signups']);
    expect(rejected.length).toBe(1);
    expect(rejected[0].errors.length).toBeGreaterThan(0);
  });

  test('DP-c resolution comes from configuration alone: a saved change governs the next report, no restart', () => {
    const before = buildTrackingReport({ config: configWith(SIGNUP_POINT), readings: {} });
    expect(before.points.map(p => p.id)).toEqual(['freelesson-signups']);
    const after = buildTrackingReport({
      config: configWith(SIGNUP_POINT, CHECKOUT_POINT),
      readings: { 'enroll-checkouts': { value: 3, at: 1796061600000, source: 'GA4 API' } },
    });
    expect(after.points.map(p => p.id)).toEqual(['freelesson-signups', 'enroll-checkouts']);
    const added = after.points.find(p => p.id === 'enroll-checkouts');
    expect(added.status).toBe('measured');
    expect(added.value).toBe(3);
  });

  test('DP-d a measured point carries its value, reading time, source route, and series', () => {
    const report = buildTrackingReport({
      config: configWith(SIGNUP_POINT),
      readings: { 'freelesson-signups': { value: 4, at: 1796061600000, source: 'FluentCRM tag query' } },
    });
    const p = report.points.find(x => x.id === 'freelesson-signups');
    expect(p.status).toBe('measured');
    expect(p.value).toBe(4);
    expect(p.at).toBe(1796061600000);
    expect(p.source).toBe('FluentCRM tag query');
    expect(p.series).toBe('funnel-signups-cumulative');
    expect(report.gaps).toEqual([]);
    expect(report.text).toMatch(/Free-lesson signups/);
    expect(report.text).toMatch(/4/);
  });

  test('DP-e a true zero reading is a measured zero, not a gap', () => {
    const report = buildTrackingReport({
      config: configWith(CHECKOUT_POINT),
      readings: { 'enroll-checkouts': { value: 0, at: 1796061600000, source: 'GA4 API' } },
    });
    const p = report.points.find(x => x.id === 'enroll-checkouts');
    expect(p.status).toBe('measured');
    expect(p.value).toBe(0);
    expect(report.gaps).toEqual([]);
  });

  test('DP-f an unreachable source is a named gap with its reason, and no zero is fabricated', () => {
    const report = buildTrackingReport({
      config: configWith(CHECKOUT_POINT),
      readings: { 'enroll-checkouts': { error: 'GA4 API unreachable: service account has no Viewer grant on the property' } },
    });
    expect(report.points.find(x => x.id === 'enroll-checkouts')).toBeUndefined();
    const gap = report.gaps.find(g => g.id === 'enroll-checkouts');
    expect(gap).toBeTruthy();
    expect(gap.reason).toMatch(/no Viewer grant/);
    expect(gap).not.toHaveProperty('value');
    expect(report.text).toMatch(/Enroll-page checkouts begun/);
    expect(report.text).toMatch(/no Viewer grant/);
  });

  test('DP-g a point defined as not instrumentable is a standing named gap carrying its configured reason', () => {
    const report = buildTrackingReport({ config: configWith(GUMROAD_VIEWS_POINT), readings: {} });
    expect(report.points.find(x => x.id === 'gumroad-product-views')).toBeUndefined();
    const gap = report.gaps.find(g => g.id === 'gumroad-product-views');
    expect(gap).toBeTruthy();
    expect(gap.reason).toMatch(/no views or analytics/);
    expect(report.text).toMatch(/Gumroad product views/);
  });

  test('DP-h a lifecycle chain view renders in chain order, each stage measured or a named gap', () => {
    const attention = {
      id: 'lesson-page-views', name: 'Lesson-page views', sourceType: 'api',
      route: 'GA4 page views on the free-lesson pages', series: 'funnel-visits-cumulative',
    };
    const purchase = {
      id: 'course-purchases', name: 'Course purchases', sourceType: 'connector',
      route: 'Payhip sale notifications', series: 'revenue-cumulative',
    };
    const config = configWith(attention, SIGNUP_POINT, CHECKOUT_POINT, purchase);
    const readings = {
      'lesson-page-views': { value: 490, at: 1796061600000, source: 'GA4 API' },
      'freelesson-signups': { value: 4, at: 1796061600000, source: 'FluentCRM tag query' },
      'enroll-checkouts': { error: 'GA4 API unreachable: service account has no Viewer grant on the property' },
      'course-purchases': { value: 0, at: 1796061600000, source: 'Payhip notifications' },
    };
    const chain = ['lesson-page-views', 'freelesson-signups', 'enroll-checkouts', 'course-purchases'];
    const view = buildChainView({ config, readings, chain });
    expect(view.stages.map(s => s.id)).toEqual(chain);
    expect(view.stages[0]).toEqual(expect.objectContaining({ status: 'measured', value: 490 }));
    expect(view.stages[1]).toEqual(expect.objectContaining({ status: 'measured', value: 4 }));
    expect(view.stages[2].status).toBe('gap');
    expect(view.stages[2].reason).toMatch(/no Viewer grant/);
    expect(view.stages[3]).toEqual(expect.objectContaining({ status: 'measured', value: 0 }));
    expect(view.text).toMatch(/Lesson-page views/);
    expect(view.text).toMatch(/Course purchases/);
  });

  test('DP-i a missing configuration is a TypeError, and an empty configuration is an honest empty report', () => {
    expect(() => buildTrackingReport({ readings: {} })).toThrow(TypeError);
    expect(() => resolveDataPoints(undefined)).toThrow(TypeError);
    const empty = buildTrackingReport({ config: configWith(), readings: {} });
    expect(empty.points).toEqual([]);
    expect(empty.gaps).toEqual([]);
    expect(empty.text).toMatch(/no data points|nothing.*configured/i);
  });
});
