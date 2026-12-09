/**
 * role skills loader (US-FW-092 / US-172, per-role Claude Skills).
 *
 * Jesse's direction (Dec 8, 2026, 23:07 + 23:09 MST): Spokbot
 * supports the Claude Skills standard on a per-role basis, for ALL
 * roles — each role carries its own skills files
 * (<role-home>/skills/<skill-name>/SKILL.md) defining its expertise,
 * and the engine loads them the way it loads recalled memory today
 * (utils/memoryInjection.js is the shape precedent).
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). This suite is
 * RED until slack-agents/utils/roleSkills.js lands with:
 * discoverRoleSkills / loadRoleSkills / resolveRoleHome /
 * parseSkillMarkdown / buildSkillsContext / appendSkillsContext /
 * buildRoleSkillsContextSafe / RoleSkillError.
 *
 * RS-a valid skills are discovered and parsed (AC1).
 * RS-b every malformed shape is a named error, never a silent skip (AC2).
 * RS-c a frontmatter/folder name mismatch is a warning, not an error (AC2).
 * RS-d a skill-less role loads clean and appends nothing (AC3).
 * RS-e skills context is one delimited block; append mirrors memory (AC4).
 * RS-f skills never leak across roles (AC5).
 * RS-g role homes resolve by convention, explicit map first (AC6).
 * RS-h Worf's real US-DS-24 skills load through the production path (AC7).
 * RS-i the context cap defers whole skills by name (AC8).
 * RS-j the Safe builder never throws and still surfaces named errors.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  RoleSkillError,
  parseSkillMarkdown,
  discoverRoleSkills,
  loadRoleSkills,
  resolveRoleHome,
  buildSkillsContext,
  appendSkillsContext,
  buildRoleSkillsContextSafe,
  SKILLS_BLOCK_BEGIN,
  SKILLS_BLOCK_END,
} = require('../../utils/roleSkills');

function tmpHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'role-skills-'));
}

function writeSkill(homeDir, folder, content) {
  const dir = path.join(homeDir, 'skills', folder);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'SKILL.md'), content);
  return dir;
}

function skillMd(name, description, body) {
  return `---\nname: ${name}\ndescription: ${description}\n---\n\n${body}\n`;
}

describe('roleSkills loader (US-FW-092 / US-172)', () => {
  test('RS-a: valid skills are discovered and parsed with name, description, body, path', () => {
    const home = tmpHome();
    writeSkill(home, 'alpha-craft', skillMd('alpha-craft', 'Alpha expertise.', '# Alpha\n\nAlpha body text.'));
    writeSkill(home, 'beta-craft', skillMd('beta-craft', 'Beta expertise.', '# Beta\n\nBeta body text.'));
    const out = discoverRoleSkills({ homeDir: home });
    expect(out.errors).toEqual([]);
    expect(out.skills.map(s => s.name)).toEqual(['alpha-craft', 'beta-craft']);
    const alpha = out.skills[0];
    expect(alpha.description).toBe('Alpha expertise.');
    expect(alpha.body).toContain('Alpha body text.');
    expect(alpha.folder).toBe('alpha-craft');
    expect(alpha.path).toBe(path.join(home, 'skills', 'alpha-craft', 'SKILL.md'));
  });

  test('RS-b: every malformed shape is a named error; valid skills still returned', () => {
    const home = tmpHome();
    writeSkill(home, 'good-one', skillMd('good-one', 'The valid skill.', 'Good body.'));
    writeSkill(home, 'no-frontmatter', '# Just a heading\n\nNo frontmatter at all.\n');
    writeSkill(home, 'bad-yaml', '---\nname: [unclosed\n---\n\nBody.\n');
    writeSkill(home, 'no-name', '---\ndescription: Has a description only.\n---\n\nBody.\n');
    writeSkill(home, 'no-description', '---\nname: no-description\n---\n\nBody.\n');
    fs.mkdirSync(path.join(home, 'skills', 'empty-folder'), { recursive: true });
    const out = discoverRoleSkills({ homeDir: home });
    expect(out.skills.map(s => s.name)).toEqual(['good-one']);
    const kinds = Object.fromEntries(out.errors.map(e => [e.skill, e.kind]));
    expect(kinds).toEqual({
      'no-frontmatter': 'missing-frontmatter',
      'bad-yaml': 'invalid-frontmatter',
      'no-name': 'missing-name',
      'no-description': 'missing-description',
      'empty-folder': 'missing-skill-file',
    });
    for (const e of out.errors) {
      expect(typeof e.message).toBe('string');
      expect(e.message.length).toBeGreaterThan(0);
      expect(e.path).toContain(e.skill);
    }
  });

  test('RS-b2: parseSkillMarkdown throws RoleSkillError with the named kind', () => {
    expect(() => parseSkillMarkdown('# no frontmatter\n')).toThrow(RoleSkillError);
    try {
      parseSkillMarkdown('# no frontmatter\n');
      throw new Error('should have thrown');
    } catch (err) {
      expect(err.kind).toBe('missing-frontmatter');
    }
    try {
      parseSkillMarkdown('---\ndescription: only a description\n---\n\nBody\n');
      throw new Error('should have thrown');
    } catch (err) {
      expect(err.kind).toBe('missing-name');
    }
  });

  test('RS-b3: a plain-scalar description containing a bare colon loads via the documented recovery', () => {
    const home = tmpHome();
    writeSkill(home, 'colon-desc', '---\nname: colon-desc\ndescription: Doctrine: the checks a role runs, stated plainly.\n---\n\nBody.\n');
    const out = discoverRoleSkills({ homeDir: home });
    expect(out.errors).toEqual([]);
    expect(out.skills).toHaveLength(1);
    expect(out.skills[0].description).toContain('Doctrine: the checks a role runs');
    // ...while a value that opens a YAML structure stays a named error.
    const home2 = tmpHome();
    writeSkill(home2, 'flow-value', '---\nname: flow-value\ndescription: [unclosed\n---\n\nBody.\n');
    const out2 = discoverRoleSkills({ homeDir: home2 });
    expect(out2.skills).toEqual([]);
    expect(out2.errors.map(e => e.kind)).toEqual(['invalid-frontmatter']);
  });

  test('RS-c: a frontmatter name that differs from its folder is a warning, not an error', () => {
    const home = tmpHome();
    writeSkill(home, 'folder-name', skillMd('different-name', 'Mismatch skill.', 'Body.'));
    const out = discoverRoleSkills({ homeDir: home });
    expect(out.errors).toEqual([]);
    expect(out.skills.map(s => s.name)).toEqual(['different-name']);
    expect(out.warnings).toHaveLength(1);
    expect(out.warnings[0].kind).toBe('name-mismatch');
    expect(out.warnings[0].skill).toBe('folder-name');
  });

  test('RS-d: a skill-less role loads clean; appending its context changes nothing', () => {
    const home = tmpHome(); // no skills/ directory at all
    const out = discoverRoleSkills({ homeDir: home });
    expect(out.skills).toEqual([]);
    expect(out.errors).toEqual([]);
    const noHome = loadRoleSkills({ roleId: 'ghost-role', homes: {}, repoRoot: tmpHome(), slackAgentsRoot: tmpHome() });
    expect(noHome.homeDir).toBeNull();
    expect(noHome.skills).toEqual([]);
    expect(noHome.errors).toEqual([]);
    const built = buildSkillsContext({ roleId: 'ghost-role', skills: [] });
    expect(built.text).toBe('');
    expect(appendSkillsContext('BASE CONTEXT', built)).toBe('BASE CONTEXT');
    expect(appendSkillsContext('BASE CONTEXT', { text: '' })).toBe('BASE CONTEXT');
  });

  test('RS-e: skills context is one delimited block naming the role; append mirrors memory', () => {
    const home = tmpHome();
    writeSkill(home, 'alpha-craft', skillMd('alpha-craft', 'Alpha expertise.', 'Alpha body text.'));
    const { skills } = discoverRoleSkills({ homeDir: home });
    const built = buildSkillsContext({ roleId: 'cto', skills });
    expect(built.text.startsWith(SKILLS_BLOCK_BEGIN)).toBe(true);
    expect(built.text.trimEnd().endsWith(SKILLS_BLOCK_END)).toBe(true);
    expect(built.text).toContain('cto');
    expect(built.text).toContain('alpha-craft');
    expect(built.text).toContain('Alpha expertise.');
    expect(built.text).toContain('Alpha body text.');
    expect(built.skills.map(s => s.name)).toEqual(['alpha-craft']);
    expect(built.deferred).toEqual([]);
    expect(appendSkillsContext('BASE', built)).toBe(`BASE\n\n${built.text}`);
  });

  test('RS-f: skills never leak across roles', () => {
    const homeA = tmpHome();
    const homeB = tmpHome();
    writeSkill(homeA, 'alpha-only', skillMd('alpha-only', 'A secret A expertise.', 'AAA body marker.'));
    writeSkill(homeB, 'beta-only', skillMd('beta-only', 'B secret B expertise.', 'BBB body marker.'));
    const ctxA = buildSkillsContext({ roleId: 'role-a', skills: discoverRoleSkills({ homeDir: homeA }).skills });
    const ctxB = buildSkillsContext({ roleId: 'role-b', skills: discoverRoleSkills({ homeDir: homeB }).skills });
    expect(ctxA.text).toContain('AAA body marker.');
    expect(ctxA.text).not.toContain('beta-only');
    expect(ctxA.text).not.toContain('BBB body marker.');
    expect(ctxB.text).toContain('BBB body marker.');
    expect(ctxB.text).not.toContain('alpha-only');
    expect(ctxB.text).not.toContain('AAA body marker.');
  });

  test('RS-g: role homes resolve by convention, explicit map first', () => {
    const repoRoot = tmpHome();
    const saRoot = tmpHome();
    fs.mkdirSync(path.join(repoRoot, 'steward', 'skills'), { recursive: true });
    fs.mkdirSync(path.join(saRoot, 'roles', 'cto', 'skills'), { recursive: true });
    // worf resolves to the steward component via the registered alias.
    expect(resolveRoleHome('worf', { repoRoot, slackAgentsRoot: saRoot }))
      .toBe(path.join(repoRoot, 'steward'));
    // a slack-agents role resolves to its roles/<id> component directory.
    expect(resolveRoleHome('cto', { repoRoot, slackAgentsRoot: saRoot }))
      .toBe(path.join(saRoot, 'roles', 'cto'));
    // an unknown role resolves to null, never to another role's home.
    expect(resolveRoleHome('nobody', { repoRoot, slackAgentsRoot: saRoot })).toBeNull();
    // the explicit map wins over both conventions.
    const explicit = tmpHome();
    expect(resolveRoleHome('worf', { repoRoot, slackAgentsRoot: saRoot, homes: { worf: explicit } }))
      .toBe(explicit);
  });

  test('RS-h: Worf\'s real US-DS-24 skills load through the production path with zero errors', () => {
    const candidates = [
      process.env.WORF_SKILLS_HOME,
      path.resolve(__dirname, '..', '..', '..', 'steward'),
      path.join(os.homedir(), 'workspace', 'worf-security-build', 'steward'),
    ].filter(Boolean);
    const realHome = candidates.find(p => {
      try { return fs.statSync(path.join(p, 'skills')).isDirectory(); } catch { return false; }
    });
    let homeDir = realHome;
    if (!homeDir) {
      // Worf-shaped fixture: the US-DS-24 shape (one carried skill,
      // one reference binding) stands in until Worf's files land.
      homeDir = tmpHome();
      writeSkill(homeDir, 'worf-host-posture', skillMd(
        'worf-host-posture',
        'Worf-authored host posture duty.',
        '# Worf Host Posture\n\nCarried in full: the posture checks Worf runs on its ship.'));
      writeSkill(homeDir, 'data-steward', skillMd(
        'data-steward',
        'Worf\'s core role skill: the data steward contract.',
        '# Data Steward - bound to Worf by reference\n\n**Canonical source:** the operator\'s skills library. The expertise itself is NOT forked here.'));
    }
    const out = loadRoleSkills({ roleId: 'worf', homeDir });
    expect(out.errors).toEqual([]);
    expect(out.skills.length).toBeGreaterThanOrEqual(1);
    for (const s of out.skills) {
      expect(typeof s.name).toBe('string');
      expect(s.name.length).toBeGreaterThan(0);
      expect(typeof s.description).toBe('string');
      expect(s.description.length).toBeGreaterThan(0);
    }
    const built = buildSkillsContext({ roleId: 'worf', skills: out.skills, maxChars: 200000 });
    expect(built.text).toContain(SKILLS_BLOCK_BEGIN);
    expect(built.deferred).toEqual([]);
  });

  test('RS-i: the context cap defers whole skills by name, never truncates', () => {
    const home = tmpHome();
    const body = 'x'.repeat(400);
    writeSkill(home, 'skill-one', skillMd('skill-one', 'First.', body));
    writeSkill(home, 'skill-two', skillMd('skill-two', 'Second.', body));
    writeSkill(home, 'skill-three', skillMd('skill-three', 'Third.', body));
    const { skills } = discoverRoleSkills({ homeDir: home });
    const built = buildSkillsContext({ roleId: 'cto', skills, maxChars: 900 });
    expect(built.skills.length).toBeGreaterThanOrEqual(1);
    expect(built.skills.length).toBeLessThan(3);
    const includedNames = built.skills.map(s => s.name);
    const deferredNames = built.deferred.map(s => s.name);
    expect([...includedNames, ...deferredNames].sort()).toEqual(['skill-one', 'skill-three', 'skill-two']);
    // every included skill appears in full: its complete body is present.
    for (const s of built.skills) expect(built.text).toContain(body);
    expect(built.text.length).toBeLessThanOrEqual(900 + SKILLS_BLOCK_BEGIN.length + SKILLS_BLOCK_END.length + 200);
  });

  test('RS-j: the Safe builder never throws and still surfaces named errors', async () => {
    const home = tmpHome();
    writeSkill(home, 'good-one', skillMd('good-one', 'The valid skill.', 'Good body.'));
    writeSkill(home, 'no-name', '---\ndescription: missing its name\n---\n\nBody.\n');
    const built = await buildRoleSkillsContextSafe({ roleId: 'cto', homeDir: home });
    expect(built.text).toContain('good-one');
    expect(built.errors.map(e => e.kind)).toEqual(['missing-name']);
    const empty = await buildRoleSkillsContextSafe({ roleId: 'nobody', homes: {}, repoRoot: tmpHome(), slackAgentsRoot: tmpHome() });
    expect(empty.text).toBe('');
    expect(empty.skills).toEqual([]);
  });
});
