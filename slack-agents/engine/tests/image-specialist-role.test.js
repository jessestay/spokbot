// image-specialist-role.test.js — US-FW-059 (registry US-139):
// a dedicated image/graphics specialist role whose configured
// LLM is chosen for image, photo, and graphics work — possibly
// an entirely different model from any other specialist's;
// image directives route to it, non-image directives never do,
// it ships with a curated best-fit default assignment
// (US-FW-062), and a finished image task returns a file plus
// a verification record.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The modules
// under test, utils/imageSpecialistRole.js and utils/roleModel.js,
// do NOT exist yet — this suite is RED until they land.
//
// The contract pinned here (all pure; no network):
//  - IMAGE_SPECIALIST_ROLE_ID is 'image-specialist'
//  - isImageDirective(directive) is true for a declared image
//    work type with operation produce | edit | fine-tune, and
//    false for any other work type
//  - selectRoleForDirective(directive, roster) returns the
//    specialist id for an image directive when the roster
//    includes the specialist, never returns it for a non-image
//    directive, and never returns it when the roster has no
//    specialist (null = follow normal routing)
//  - the specialist's model resolves through the same per-role
//    configuration as every role (US-133): its own override,
//    independent of other roles (including the video
//    specialist) and of the crew default
//  - with no operator override, the specialist resolves to its
//    SHIPPED best-fit default (config.shippedDefaults), source
//    'shipped-default' (US-142); an operator override replaces
//    it (source 'role') and removing the override restores it
//  - validateImageDeliverable(result) -> { complete, missing }:
//    complete only with both a media file and a verification
//    record; missing names what is absent ('file' /
//    'verification')
'use strict';

const {
  IMAGE_SPECIALIST_ROLE_ID,
  isImageDirective,
  selectRoleForDirective,
  validateImageDeliverable,
} = require('../../utils/imageSpecialistRole');
const { resolveRoleModel } = require('../../utils/roleModel');

const ROSTER = [
  { id: 'cto', specialties: ['code', 'systems'] },
  { id: 'cmo', specialties: ['marketing'] },
  { id: 'image-specialist', specialties: ['image'] },
];
const ROSTER_NO_SPECIALIST = ROSTER.filter((r) => r.id !== 'image-specialist');

describe('imageSpecialistRole — image and graphics specialist (US-139)', () => {
  test('IS-a the specialist role id is image-specialist', () => {
    expect(IMAGE_SPECIALIST_ROLE_ID).toBe('image-specialist');
  });

  test('IS-b a produce-image directive is recognized and routed to the specialist', () => {
    const d = { workType: 'image', operation: 'produce' };
    expect(isImageDirective(d)).toBe(true);
    expect(selectRoleForDirective(d, ROSTER)).toBe('image-specialist');
  });

  test('IS-c edit and fine-tune directives route to the specialist', () => {
    expect(selectRoleForDirective({ workType: 'image', operation: 'edit' }, ROSTER)).toBe('image-specialist');
    expect(selectRoleForDirective({ workType: 'image', operation: 'fine-tune' }, ROSTER)).toBe('image-specialist');
  });

  test('IS-d a non-image directive never routes to the specialist', () => {
    for (const workType of ['research', 'code', 'copy', 'video', 'legal']) {
      const d = { workType, operation: 'produce' };
      expect(isImageDirective(d)).toBe(false);
      expect(selectRoleForDirective(d, ROSTER)).not.toBe('image-specialist');
    }
  });

  test('IS-e with no specialist on the roster, an image directive names no specialist', () => {
    const d = { workType: 'image', operation: 'produce' };
    expect(selectRoleForDirective(d, ROSTER_NO_SPECIALIST)).not.toBe('image-specialist');
    expect(selectRoleForDirective(d, ROSTER_NO_SPECIALIST)).toBeNull();
  });

  test('IS-f the specialist\'s model assignment is independent of other roles', () => {
    const config = {
      defaultModel: 'local-default-llm',
      roleModels: { 'video-producer': 'video-tuned-llm', 'image-specialist': 'image-tuned-llm' },
      availableModels: ['local-default-llm', 'video-tuned-llm', 'image-tuned-llm'],
    };
    const r = resolveRoleModel(IMAGE_SPECIALIST_ROLE_ID, config);
    expect(r.model).toBe('image-tuned-llm');
    expect(r.source).toBe('role');
    expect(resolveRoleModel('video-producer', config).model).toBe('video-tuned-llm');
    expect(resolveRoleModel('cmo', config).model).toBe('local-default-llm');
  });

  test('IS-g with no operator configuration, the specialist resolves to its shipped default', () => {
    const config = {
      defaultModel: 'local-default-llm',
      roleModels: {},
      shippedDefaults: { 'image-specialist': 'image-tuned-llm' },
      availableModels: ['local-default-llm', 'image-tuned-llm'],
    };
    const r = resolveRoleModel(IMAGE_SPECIALIST_ROLE_ID, config);
    expect(r.model).toBe('image-tuned-llm');
    expect(r.source).toBe('shipped-default');
  });

  test('IS-h an operator override replaces the shipped default; removing it restores the shipped default', () => {
    const base = {
      defaultModel: 'local-default-llm',
      shippedDefaults: { 'image-specialist': 'image-tuned-llm' },
      availableModels: ['local-default-llm', 'image-tuned-llm', 'operator-pick'],
    };
    const overridden = resolveRoleModel(IMAGE_SPECIALIST_ROLE_ID, { ...base, roleModels: { 'image-specialist': 'operator-pick' } });
    expect(overridden.model).toBe('operator-pick');
    expect(overridden.source).toBe('role');
    const restored = resolveRoleModel(IMAGE_SPECIALIST_ROLE_ID, { ...base, roleModels: {} });
    expect(restored.model).toBe('image-tuned-llm');
    expect(restored.source).toBe('shipped-default');
  });

  test('IS-i a deliverable with file and verification is complete', () => {
    const v = validateImageDeliverable({
      file: 'graphics/launch-thumbnail-v2.png',
      verification: { checked: true, method: 'opened: 1200x628 PNG, requested crop and text applied' },
    });
    expect(v.complete).toBe(true);
    expect(v.missing).toEqual([]);
  });

  test('IS-j a deliverable missing its file is incomplete, naming the file', () => {
    const v = validateImageDeliverable({
      verification: { checked: true, method: 'opened and checked' },
    });
    expect(v.complete).toBe(false);
    expect(v.missing).toContain('file');
  });

  test('IS-k a deliverable missing its verification is incomplete, naming it', () => {
    const v = validateImageDeliverable({ file: 'graphics/launch-thumbnail-v2.png' });
    expect(v.complete).toBe(false);
    expect(v.missing).toContain('verification');
  });
});
