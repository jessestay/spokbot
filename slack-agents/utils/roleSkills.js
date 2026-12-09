// utils/roleSkills.js — US-FW-092 (registry US-172):
// the engine's per-role skills loader. Spokbot supports the Claude
// Skills standard on a per-role basis (Jesse, Dec 8, 2026, 23:07 +
// 23:09 MST): a role's expertise lives in its own files at
// <role-home>/skills/<skill-name>/SKILL.md — one folder per skill,
// YAML frontmatter (name, description), expertise in the body.
//
// This module is shaped after utils/memoryInjection.js, the
// engine's existing knowledge-to-context path: discovery returns
// the parsed material plus named problems, buildSkillsContext
// formats it as one delimited block, appendSkillsContext appends
// that block to a generation context, and the Safe builder never
// throws into a generation path. The stores and doctrine of other
// modules are unchanged; per-agent wiring of the append call is
// the live cutover, deliberately not part of US-FW-092 (Gate 3 is
// mid-cycle).
//
// Validation is loud by design: every malformed SKILL.md is a
// named error in the discovery result (missing-frontmatter,
// invalid-frontmatter, missing-name, missing-description,
// missing-skill-file) and the defective skill is excluded —
// nothing is ever silently skipped. A frontmatter name that
// differs from its folder name is a named warning (name-mismatch),
// not an error.
'use strict';

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const SKILLS_BLOCK_BEGIN = "[BEGIN ROLE SKILLS - THIS ROLE'S OWN EXPERTISE]";
const SKILLS_BLOCK_END = '[END ROLE SKILLS]';
const BLOCK_NOTICE = "The following skills define this role's own expertise and knowledge, loaded from its role home in the Claude Skills standard format. They belong to this role only; no other role's skills are included.";
const DEFAULT_MAX_CONTEXT_CHARS = 16000;

// Role ids whose component directory at the repo root is not
// named for the role. Worf's home is steward/ (US-DS series).
const ROLE_HOME_ALIASES = { worf: 'steward' };

class RoleSkillError extends Error {
  constructor(kind, message, { skill = null, path: skillPath = null } = {}) {
    super(message);
    this.name = 'RoleSkillError';
    this.kind = kind;
    this.skill = skill;
    this.path = skillPath;
  }
}

function defaultSlackAgentsRoot() {
  return path.resolve(__dirname, '..');
}

function defaultRepoRoot() {
  return path.resolve(__dirname, '..', '..');
}

function isDirectory(p) {
  try { return fs.statSync(p).isDirectory(); } catch { return false; }
}

/**
 * Resolve a role's home directory. Order: an explicit `homes`
 * map entry wins; then a repo-root component directory (the
 * registered alias, else a directory named for the role); then a
 * slack-agents role's own component directory at roles/<role-id>.
 * Returns null when no home exists — never another role's home.
 */
function resolveRoleHome(roleId, { homes, repoRoot, slackAgentsRoot } = {}) {
  if (typeof roleId !== 'string' || roleId.length === 0) {
    throw new TypeError('resolveRoleHome requires a non-empty roleId');
  }
  if (homes && typeof homes[roleId] === 'string' && homes[roleId].length > 0) {
    return homes[roleId];
  }
  const repo = repoRoot || defaultRepoRoot();
  const alias = ROLE_HOME_ALIASES[roleId];
  if (alias) {
    const aliased = path.join(repo, alias);
    if (isDirectory(aliased)) return aliased;
  }
  const named = path.join(repo, roleId);
  if (isDirectory(named)) return named;
  const sa = slackAgentsRoot || defaultSlackAgentsRoot();
  const roleComponent = path.join(sa, 'roles', roleId);
  if (isDirectory(roleComponent)) return roleComponent;
  return null;
}

/**
 * Parse one SKILL.md document. Returns { name, description, body }.
 * Throws RoleSkillError with a named kind on any malformed shape.
 */
function parseSkillMarkdown(content, { skill = null, path: skillPath = null } = {}) {
  if (typeof content !== 'string') {
    throw new RoleSkillError('invalid-frontmatter', 'SKILL.md content is not a string', { skill, path: skillPath });
  }
  const text = content.replace(/^﻿/, '');
  const lines = text.split(/\r?\n/);
  if (lines[0].trim() !== '---') {
    throw new RoleSkillError('missing-frontmatter', 'SKILL.md has no frontmatter block', { skill, path: skillPath });
  }
  let closeIdx = -1;
  for (let i = 1; i < lines.length; i++) {
    const t = lines[i].trim();
    if (t === '---' || t === '...') { closeIdx = i; break; }
  }
  if (closeIdx === -1) {
    throw new RoleSkillError('invalid-frontmatter', 'SKILL.md frontmatter block is never closed', { skill, path: skillPath });
  }
  let parsed;
  try {
    parsed = yaml.load(lines.slice(1, closeIdx).join('\n'));
  } catch (err) {
    // Stage two (US-FW-092 contract): documented plain-scalar
    // recovery. Authored role files in the wild — the US-DS-24
    // Worf skills are the first — write descriptions as plain
    // scalars containing bare colons, which strict YAML rejects;
    // the steward's own tooling already reads that shape. Recover
    // name/description as everything after the first colon on
    // their lines; refuse values that open a YAML structure, so
    // genuinely broken frontmatter stays a named error.
    parsed = recoverPlainScalarFrontmatter(lines.slice(1, closeIdx));
    if (!parsed) {
      throw new RoleSkillError('invalid-frontmatter', `SKILL.md frontmatter is not valid YAML: ${err.message}`, { skill, path: skillPath });
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new RoleSkillError('invalid-frontmatter', 'SKILL.md frontmatter is not a mapping', { skill, path: skillPath });
  }
  if (typeof parsed.name !== 'string' || parsed.name.trim().length === 0) {
    throw new RoleSkillError('missing-name', 'SKILL.md frontmatter has no non-empty string "name"', { skill, path: skillPath });
  }
  if (typeof parsed.description !== 'string' || parsed.description.trim().length === 0) {
    throw new RoleSkillError('missing-description', 'SKILL.md frontmatter has no non-empty string "description"', { skill, path: skillPath });
  }
  return {
    name: parsed.name.trim(),
    description: parsed.description.trim(),
    body: lines.slice(closeIdx + 1).join('\n').trim(),
  };
}

const YAML_STRUCTURE_OPENERS = ['[', '{', '|', '>', '&', '*', '!', '%', '@', '`'];

/**
 * Plain-scalar frontmatter recovery (stage two of
 * parseSkillMarkdown). Reads `key: value` lines, folding
 * continuation lines into the current field, and returns
 * { name, description } — or null when the block is not a plain
 * key/value shape or a value opens a YAML structure.
 */
function recoverPlainScalarFrontmatter(blockLines) {
  const fields = {};
  let current = null;
  for (const raw of blockLines) {
    const line = raw.replace(/\s+$/, '');
    if (line.trim().length === 0) continue;
    const m = line.match(/^([A-Za-z0-9_-]+):\s?(.*)$/);
    if (m && !line.startsWith(' ') && !line.startsWith('\t')) {
      current = m[1];
      fields[current] = m[2];
    } else if (current) {
      fields[current] = `${fields[current]} ${line.trim()}`.trim();
    } else {
      return null;
    }
  }
  for (const key of ['name', 'description']) {
    const v = fields[key];
    if (typeof v === 'string' && v.length > 0 && YAML_STRUCTURE_OPENERS.some(op => v.startsWith(op))) {
      return null;
    }
  }
  if (!('name' in fields) && !('description' in fields)) return null;
  return fields;
}

/**
 * Discover and parse every skill under <homeDir>/skills.
 * A home with no skills/ directory is graceful absence: an empty
 * result with no errors (the role runs exactly as it does today).
 * Every defective folder is a named error and is excluded; valid
 * skills alongside are still returned.
 */
function discoverRoleSkills({ homeDir } = {}) {
  const result = { homeDir: homeDir || null, skillsDir: null, skills: [], errors: [], warnings: [] };
  if (!homeDir) return result;
  const skillsDir = path.join(homeDir, 'skills');
  if (!isDirectory(skillsDir)) return result;
  result.skillsDir = skillsDir;
  const folders = fs.readdirSync(skillsDir, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => d.name)
    .sort();
  for (const folder of folders) {
    const skillPath = path.join(skillsDir, folder, 'SKILL.md');
    if (!fs.existsSync(skillPath)) {
      result.errors.push({
        skill: folder,
        kind: 'missing-skill-file',
        message: `skills/${folder} has no SKILL.md`,
        path: path.join(skillsDir, folder),
      });
      continue;
    }
    let content;
    try {
      content = fs.readFileSync(skillPath, 'utf8');
    } catch (err) {
      result.errors.push({
        skill: folder,
        kind: 'unreadable-skill',
        message: `skills/${folder}/SKILL.md could not be read: ${err.message}`,
        path: skillPath,
      });
      continue;
    }
    try {
      const parsed = parseSkillMarkdown(content, { skill: folder, path: skillPath });
      if (parsed.name !== folder) {
        result.warnings.push({
          skill: folder,
          kind: 'name-mismatch',
          message: `frontmatter name "${parsed.name}" differs from folder name "${folder}"`,
          path: skillPath,
        });
      }
      result.skills.push({ ...parsed, folder, path: skillPath });
    } catch (err) {
      if (err instanceof RoleSkillError) {
        result.errors.push({ skill: folder, kind: err.kind, message: err.message, path: skillPath });
      } else {
        result.errors.push({ skill: folder, kind: 'invalid-frontmatter', message: err.message, path: skillPath });
      }
    }
  }
  return result;
}

/**
 * Load a role's skills: resolve its home (unless homeDir is
 * given), then discover. A role with no home gets an empty,
 * error-free result.
 */
function loadRoleSkills({ roleId, homeDir, homes, repoRoot, slackAgentsRoot } = {}) {
  const home = homeDir || resolveRoleHome(roleId, { homes, repoRoot, slackAgentsRoot });
  if (!home) return { roleId, homeDir: null, skillsDir: null, skills: [], errors: [], warnings: [] };
  const found = discoverRoleSkills({ homeDir: home });
  return { roleId, ...found };
}

function renderSkillsBlock(roleId, included) {
  const header = `${SKILLS_BLOCK_BEGIN}\n${BLOCK_NOTICE}\nSkills for role "${roleId}":`;
  const sections = included.map(s => `## Skill: ${s.name}\n${s.description}\n\n${s.body}`);
  return `${header}\n\n${sections.join('\n\n')}\n${SKILLS_BLOCK_END}`;
}

/**
 * Format a role's skills as one delimited context block. Only
 * whole skills are included under the character cap; a skill
 * that would cross the cap is named in `deferred`, never
 * truncated and never dropped silently.
 */
function buildSkillsContext({ roleId, skills, maxChars } = {}) {
  if (!Array.isArray(skills) || skills.length === 0) {
    return { text: '', skills: [], deferred: [] };
  }
  const cap = typeof maxChars === 'number' && maxChars > 0 ? maxChars : DEFAULT_MAX_CONTEXT_CHARS;
  const included = [];
  const deferred = [];
  for (const skill of skills) {
    const candidate = renderSkillsBlock(roleId, [...included, skill]);
    if (candidate.length <= cap) included.push(skill);
    else deferred.push(skill);
  }
  if (included.length === 0) return { text: '', skills: [], deferred };
  return { text: renderSkillsBlock(roleId, included), skills: included, deferred };
}

/** Append a built skills block to a generation context (mirrors appendMemoryContext). */
function appendSkillsContext(context, built) {
  const text = typeof built === 'string' ? built : (built && typeof built.text === 'string' ? built.text : '');
  if (!text) return context;
  return `${context}\n\n${text}`;
}

/**
 * Safe builder for generation paths (mirrors
 * buildMemoryInjectionSafe): never throws. Named discovery
 * errors are surfaced on the result and logged, valid skills
 * still load, and an unresolvable role yields an empty block.
 */
async function buildRoleSkillsContextSafe({ roleId, homeDir, homes, repoRoot, slackAgentsRoot, maxChars } = {}) {
  try {
    const loaded = loadRoleSkills({ roleId, homeDir, homes, repoRoot, slackAgentsRoot });
    const built = buildSkillsContext({ roleId, skills: loaded.skills, maxChars });
    if (loaded.errors.length > 0) {
      console.error(`[roleSkills] ${roleId}: ${loaded.errors.length} malformed skill(s): ${loaded.errors.map(e => `${e.skill} (${e.kind})`).join(', ')}`);
    }
    return { ...built, errors: loaded.errors, warnings: loaded.warnings, homeDir: loaded.homeDir };
  } catch (err) {
    console.error(`[roleSkills] ${roleId}: skills load failed: ${err.message}`);
    return { text: '', skills: [], deferred: [], errors: [{ skill: roleId, kind: 'load-failed', message: err.message }], warnings: [], homeDir: null };
  }
}

module.exports = {
  RoleSkillError,
  ROLE_HOME_ALIASES,
  SKILLS_BLOCK_BEGIN,
  SKILLS_BLOCK_END,
  DEFAULT_MAX_CONTEXT_CHARS,
  resolveRoleHome,
  parseSkillMarkdown,
  discoverRoleSkills,
  loadRoleSkills,
  buildSkillsContext,
  appendSkillsContext,
  buildRoleSkillsContextSafe,
};
