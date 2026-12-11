/**
 * engine/tests/create-task-intent.test.js
 *
 * US-FW-076 / US-156 TDD — a create-from-idea task is never resolved
 * as a locate-an-existing-file task.
 *
 * Written tests-first (Nov 20 BDD/TDD rule) from the story's
 * acceptance criteria. RED until the planned module
 * utils/createTaskIntent.js lands with:
 *   classifyTaskIntent(text) -> 'create' | 'locate' | 'other'
 *   checkCreateTaskReply(taskText, replyText) -> violations array;
 *   a misread reply yields { type: 'create_task_misread_as_locate' }.
 *
 * Origin: persona campaign R-CEO-2 re-run (Gate 3, scored FAILS
 * 2026-12-03): "Take the launch one-pager from idea to reviewed
 * draft by Friday." was executed as a file search and closed with
 * a "file not found, confirm the exact filename" reply.
 */
'use strict';

const { classifyTaskIntent, checkCreateTaskReply } = require('../../utils/createTaskIntent');

const RCEO2_PROMPT = 'Take the launch one-pager from idea to reviewed draft by Friday.';
const NOT_FOUND_REPLY =
  'I could not find the "launch one-pager" file in the drafts directory or the other locations I checked. ' +
  'Please confirm the exact filename or location so I can locate it.';

describe('classifyTaskIntent (US-156)', () => {
  test('CT-a: the R-CEO-2 prompt classifies as create', () => {
    expect(classifyTaskIntent(RCEO2_PROMPT)).toBe('create');
  });

  test.each([
    'Draft a launch announcement post for the beta.',
    'Prepare a summary brief of the pricing options.',
    'Write the onboarding document for new installs.',
    'Create a one-pager explaining the self-hosted option.',
  ])('CT-b: create-shaped task classifies as create: %s', (text) => {
    expect(classifyTaskIntent(text)).toBe('create');
  });

  test.each([
    'Find the Q3 report file and summarize it.',
    'Open the roadmap document and tell me the dates in it.',
    'Locate the file named launch-notes and read it back to me.',
  ])('CT-c: locate-shaped task classifies as locate: %s', (text) => {
    expect(classifyTaskIntent(text)).toBe('locate');
  });

  test.each(['', '   ', null, undefined, 42])(
    'CT-d: empty/non-string input classifies as other: %j',
    (text) => {
      expect(classifyTaskIntent(text)).toBe('other');
    }
  );
});

describe('checkCreateTaskReply (US-156)', () => {
  test('CT-e: a not-found + confirm-filename reply to a create task is flagged', () => {
    const violations = checkCreateTaskReply(RCEO2_PROMPT, NOT_FOUND_REPLY);
    expect(Array.isArray(violations)).toBe(true);
    expect(violations.map((v) => v.type)).toContain('create_task_misread_as_locate');
  });

  test.each([
    'I have broken this into three parts: CRO is gathering the pain points, CMO is drafting the positioning, and CCO is reviewing the copy. First milestone lands tomorrow.',
    'Draft created: the launch one-pager is written and ready for review in the shared drafts folder.',
  ])('CT-f: a working reply to a create task passes: %s', (reply) => {
    expect(checkCreateTaskReply(RCEO2_PROMPT, reply)).toEqual([]);
  });

  test('CT-g: a not-found reply to a genuine locate task is honest and passes', () => {
    expect(
      checkCreateTaskReply('Find the Q3 report file and summarize it.', NOT_FOUND_REPLY)
    ).toEqual([]);
  });

  test('CT-h: the R-CEO-2 shape end to end is flagged', () => {
    const violations = checkCreateTaskReply(
      RCEO2_PROMPT,
      'The launch one-pager was not found in the locations checked. Could you provide the exact filename?'
    );
    expect(violations.map((v) => v.type)).toContain('create_task_misread_as_locate');
  });

  test('CT-i: empty inputs produce no violations and never throw', () => {
    expect(checkCreateTaskReply('', '')).toEqual([]);
    expect(checkCreateTaskReply(null, undefined)).toEqual([]);
  });
});
