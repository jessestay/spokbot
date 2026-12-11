// video-specialist-role.test.js — US-FW-058 (registry US-138):
// a dedicated video producer/editor role whose configured LLM
// is chosen for video work; video directives route to it,
// non-video directives never do, and a finished video task
// returns a file plus a verification record.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The modules
// under test, utils/videoSpecialistRole.js and utils/roleModel.js,
// do NOT exist yet — this suite is RED until they land.
//
// The contract pinned here (all pure; no network):
//  - VIDEO_SPECIALIST_ROLE_ID is 'video-producer'
//  - isVideoDirective(directive) is true for a declared video
//    work type with operation produce | edit | fine-tune, and
//    false for any other work type
//  - selectRoleForDirective(directive, roster) returns the
//    specialist id for a video directive when the roster
//    includes the specialist, never returns it for a non-video
//    directive, and never returns it when the roster has no
//    specialist (null = follow normal routing)
//  - the specialist's model resolves through the same per-role
//    configuration as every role (US-133): its own override,
//    independent of other roles and of the crew default
//  - validateVideoDeliverable(result) -> { complete, missing }:
//    complete only with both a media file and a verification
//    record; missing names what is absent ('file' /
//    'verification')
'use strict';

const {
  VIDEO_SPECIALIST_ROLE_ID,
  isVideoDirective,
  selectRoleForDirective,
  validateVideoDeliverable,
} = require('../../utils/videoSpecialistRole');
const { resolveRoleModel } = require('../../utils/roleModel');

const ROSTER = [
  { id: 'cto', specialties: ['code', 'systems'] },
  { id: 'cmo', specialties: ['marketing'] },
  { id: 'video-producer', specialties: ['video'] },
];
const ROSTER_NO_SPECIALIST = ROSTER.filter((r) => r.id !== 'video-producer');

describe('videoSpecialistRole — video production specialist (US-138)', () => {
  test('VS-a the specialist role id is video-producer', () => {
    expect(VIDEO_SPECIALIST_ROLE_ID).toBe('video-producer');
  });

  test('VS-b a produce-video directive is recognized and routed to the specialist', () => {
    const d = { workType: 'video', operation: 'produce' };
    expect(isVideoDirective(d)).toBe(true);
    expect(selectRoleForDirective(d, ROSTER)).toBe('video-producer');
  });

  test('VS-c edit and fine-tune directives route to the specialist', () => {
    expect(selectRoleForDirective({ workType: 'video', operation: 'edit' }, ROSTER)).toBe('video-producer');
    expect(selectRoleForDirective({ workType: 'video', operation: 'fine-tune' }, ROSTER)).toBe('video-producer');
  });

  test('VS-d a non-video directive never routes to the specialist', () => {
    for (const workType of ['research', 'code', 'copy', 'legal']) {
      const d = { workType, operation: 'produce' };
      expect(isVideoDirective(d)).toBe(false);
      expect(selectRoleForDirective(d, ROSTER)).not.toBe('video-producer');
    }
  });

  test('VS-e with no specialist on the roster, a video directive names no specialist', () => {
    const d = { workType: 'video', operation: 'produce' };
    expect(selectRoleForDirective(d, ROSTER_NO_SPECIALIST)).not.toBe('video-producer');
    expect(selectRoleForDirective(d, ROSTER_NO_SPECIALIST)).toBeNull();
  });

  test('VS-f the specialist\'s model assignment is independent of other roles', () => {
    const config = {
      defaultModel: 'local-default-llm',
      roleModels: { cto: 'strong-reasoner', 'video-producer': 'video-tuned-llm' },
      availableModels: ['local-default-llm', 'strong-reasoner', 'video-tuned-llm'],
    };
    const r = resolveRoleModel(VIDEO_SPECIALIST_ROLE_ID, config);
    expect(r.model).toBe('video-tuned-llm');
    expect(r.source).toBe('role');
    expect(resolveRoleModel('cto', config).model).toBe('strong-reasoner');
    expect(resolveRoleModel('cmo', config).model).toBe('local-default-llm');
  });

  test('VS-g a deliverable with file and verification is complete', () => {
    const v = validateVideoDeliverable({
      file: 'shorts/landing-punch-in-15s.mp4',
      verification: { checked: true, method: 'watched back: 15s, vertical, captions present' },
    });
    expect(v.complete).toBe(true);
    expect(v.missing).toEqual([]);
  });

  test('VS-h a deliverable missing its file is incomplete, naming the file', () => {
    const v = validateVideoDeliverable({
      verification: { checked: true, method: 'watched back' },
    });
    expect(v.complete).toBe(false);
    expect(v.missing).toContain('file');
  });

  test('VS-i a deliverable missing its verification is incomplete, naming it', () => {
    const v = validateVideoDeliverable({ file: 'shorts/landing-punch-in-15s.mp4' });
    expect(v.complete).toBe(false);
    expect(v.missing).toContain('verification');
  });
});
