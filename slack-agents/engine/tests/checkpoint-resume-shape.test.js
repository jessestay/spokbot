'use strict';
// US-165 / US-FW-085 — checkpoint resume shape guard. RED until utils/checkpointResumeGuard.js lands.
const { assessCheckpointResume, prepareResumeMessages, CONTINUATION_TEXT } = require('../../utils/checkpointResumeGuard');

const histEndingAssistant = [
  { role: 'user', content: 'Take the launch one-pager from idea to reviewed draft by Friday.' },
  { role: 'assistant', content: '', tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'loadToolSchema', arguments: '{"name":"vikunjaComment"}' } }] },
  { role: 'tool', tool_call_id: 'call_1', content: '{"ok":true}' },
  { role: 'assistant', content: 'I have loaded the schema for the vikunjaComment tool.' },
];

describe('US-165 checkpoint resume shape guard', () => {
  test('RG-a terminal checkpoint assesses complete and prepares no messages', () => {
    const cp = { status: 'done', messages: histEndingAssistant };
    expect(assessCheckpointResume(cp)).toBe('complete');
    expect(prepareResumeMessages(cp)).toBeNull();
    const dead = { status: 'permanently_dead', messages: histEndingAssistant };
    expect(assessCheckpointResume(dead)).toBe('complete');
    expect(prepareResumeMessages(dead)).toBeNull();
  });
  test('RG-b assistant-ending running history gains a user continuation turn', () => {
    const cp = { status: 'running', messages: histEndingAssistant };
    expect(assessCheckpointResume(cp)).toBe('needs-continuation');
    const out = prepareResumeMessages(cp);
    expect(out).toHaveLength(histEndingAssistant.length + 1);
    expect(out[out.length - 1]).toEqual({ role: 'user', content: CONTINUATION_TEXT });
    expect(out.slice(0, -1)).toEqual(histEndingAssistant);
    expect(typeof CONTINUATION_TEXT).toBe('string');
    expect(CONTINUATION_TEXT.length).toBeGreaterThan(0);
  });
  test('RG-c user-ending history is ready and unchanged', () => {
    const msgs = [
      { role: 'user', content: 'First instruction.' },
      { role: 'assistant', content: 'Working on it.' },
      { role: 'user', content: 'And also check the schedule.' },
    ];
    const cp = { status: 'running', messages: msgs };
    expect(assessCheckpointResume(cp)).toBe('ready');
    expect(prepareResumeMessages(cp)).toEqual(msgs);
  });
  test('RG-d tool-ending history is ready and unchanged', () => {
    const msgs = [
      { role: 'user', content: 'Read the file.' },
      { role: 'assistant', content: '', tool_calls: [{ id: 'call_9', type: 'function', function: { name: 'fileRead', arguments: '{"path":"x"}' } }] },
      { role: 'tool', tool_call_id: 'call_9', content: 'file contents' },
    ];
    const cp = { status: 'running', messages: msgs };
    expect(assessCheckpointResume(cp)).toBe('ready');
    expect(prepareResumeMessages(cp)).toEqual(msgs);
  });
  test('RG-e empty or missing history is a clean ready start', () => {
    expect(assessCheckpointResume({ status: 'running', messages: [] })).toBe('ready');
    expect(prepareResumeMessages({ status: 'running', messages: [] })).toEqual([]);
    expect(assessCheckpointResume({})).toBe('ready');
    expect(prepareResumeMessages({})).toEqual([]);
    expect(assessCheckpointResume(null)).toBe('ready');
    expect(prepareResumeMessages(null)).toEqual([]);
  });
  test('RG-f the caller checkpoint is never mutated', () => {
    const cp = { status: 'running', messages: JSON.parse(JSON.stringify(histEndingAssistant)) };
    const before = JSON.stringify(cp);
    const out = prepareResumeMessages(cp);
    out.push({ role: 'user', content: 'extra' });
    expect(JSON.stringify(cp)).toBe(before);
  });
});
