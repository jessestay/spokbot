// src/gateCore.js — the Worf private-data gate core (US-FW-206).
//
// Jesse's rule (Dec 23, 2026, 20:40 MST): "All private data in Spokbot
// should go through worf first before deciding what to do with it."
//
// This module is the decision half of that rule. It is deterministic:
// the same request under the same policy always earns the same decision.
// It never sees values — a request carries a reference name, a data
// class, an action, a purpose, and a destination — and its outputs
// (decisions and audit records) carry metadata only. The vocabulary
// (classes, owner-only classes, policy-before-anything, metadata-only
// audit) mirrors the desktop steward's policy in steward/.
'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULT_POLICY_PATH = path.join(__dirname, '..', 'policy.json');
const DEFAULT_AUDIT_PATH = path.join(__dirname, '..', '..', '..', 'logs', 'worf-gate-audit.log');
const UNSTRUCTURED_REF = '[unstructured-ref]';
const REF_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.\-:/]{0,79}$/;

function loadPolicy(policyPath) {
  const p = policyPath || process.env.WORF_GATE_POLICY_PATH || DEFAULT_POLICY_PATH;
  const raw = fs.readFileSync(p, 'utf8');
  const policy = JSON.parse(raw);
  for (const key of ['version', 'classes', 'ownerOnlyClasses', 'actions', 'knownRoles']) {
    if (!policy[key]) throw new Error(`worf-gate policy ${p} is missing "${key}"`);
  }
  return policy;
}

// A reference is a NAME (a credential's name, a thread id, a dataset
// label). Anything else — free text, something value-shaped — is masked
// so it can never ride into a decision or an audit record.
function sanitizeRef(ref) {
  if (typeof ref !== 'string') return UNSTRUCTURED_REF;
  const trimmed = ref.trim();
  if (!REF_PATTERN.test(trimmed)) return UNSTRUCTURED_REF;
  return trimmed;
}

function normalizeRole(role) {
  return String(role || '').trim().toLowerCase().replace(/[\s-]+/g, '');
}

// Crew roles are known to the policy under their agent ids; the hands
// speak in MACF role names (CMO, CTO, …), which are the same roles in
// capitals. Both spellings resolve here so a decision never turns on
// capitalization.
const ROLE_ALIASES = {
  execpm: 'execpm',
  cmo: 'cmo', cco: 'cco', cro: 'cro', cfo: 'cfo', cto: 'cto', cuxo: 'cuxo',
  lawyer: 'lawyer', jobcoach: 'jobcoach', facebook: 'facebook', hr: 'hr',
  worf: 'worf', ceo: 'ceo', owner: 'owner',
};

function canonicalRole(role) {
  const n = normalizeRole(role);
  return ROLE_ALIASES[n] || n;
}

function baseDecision(request, policy) {
  return {
    requesterRole: canonicalRole(request && request.requesterRole),
    dataRef: sanitizeRef(request && request.dataRef),
    dataClass: request && request.dataClass,
    action: request && request.action,
    destination: (request && request.destination) || 'internal',
    ownerDirective: Boolean(request && request.ownerDirective),
    policyVersion: policy.version,
    decidedAt: new Date().toISOString(),
  };
}

function decide(request, policy) {
  const out = baseDecision(request || {}, policy);
  const deny = (reason) => ({ ...out, decision: 'deny', reason });
  const escalate = (reason) => ({ ...out, decision: 'escalate', reason });
  const allow = (reason) => ({ ...out, decision: 'allow', reason });

  // Shape first: an unparseable request gets nothing.
  if (!request || typeof request !== 'object') return deny('invalid_request');
  if (!policy.knownRoles.includes(out.requesterRole)) return deny('unknown_role');
  if (!policy.classes.includes(out.dataClass)) return deny('unknown_class');
  if (!policy.actions.includes(out.action)) return deny('unknown_action');
  if (!policy.destinations.includes(out.destination)) return deny('unknown_destination');
  if (typeof request.purpose !== 'string' || !request.purpose.trim()) {
    return deny('missing_purpose');
  }

  // The policy's own kill switch (a reviewed policy edit, never a
  // caller-supplied flag): everything denies until it is lifted.
  if (policy.denyAll === true) return deny('policy_deny_all');

  const { dataClass, action, destination } = out;
  const isOwnerOnly = policy.ownerOnlyClasses.includes(dataClass);

  // Owner-only classes (US-FW-206 AC4 + US-FW-208): crew roles escalate;
  // a bare owner claim escalates too — a claimed role is not proof, so
  // the standard path treats it as unverified. Worf may act only under
  // a flagged owner directive, and never to forward or publish.
  if (isOwnerOnly) {
    if (out.requesterRole === 'worf' && out.ownerDirective
      && ['read', 'store', 'delete'].includes(action)) {
      return allow('owner_class_steward_under_owner_directive');
    }
    return escalate('owner_only_class');
  }

  if (dataClass === 'public') return allow('not_private');

  if (dataClass === 'credentials') {
    switch (action) {
      case 'publish': return deny('credentials_never_publish');
      case 'forward': return deny('credentials_never_forward');
      case 'read': return deny('credential_values_stay_home');
      case 'delete': return escalate('credential_delete_escalates');
      case 'store': return allow('credential_store_reference');
      case 'use-credential': return allow('credential_use_by_reference');
      default: return deny('no_rule_matched');
    }
  }

  if (dataClass === 'private-communications') {
    if (action === 'publish') return deny('communications_never_publish');
    if (action === 'forward' && destination !== 'internal') {
      return {
        ...out,
        decision: 'redact',
        reason: 'communications_external_redact',
        redactFields: (policy.redactFields || {})['private-communications'] || [],
      };
    }
    return allow('communications_internal');
  }

  if (dataClass === 'personal-identifiers') {
    if (action === 'publish' || (action === 'forward' && destination !== 'internal')) {
      return {
        ...out,
        decision: 'redact',
        reason: 'identifiers_redact_on_exit',
        redactFields: (policy.redactFields || {})['personal-identifiers'] || [],
      };
    }
    return allow('identifiers_internal');
  }

  if (dataClass === 'business-confidential') {
    if (action === 'publish' || (action === 'forward' && destination !== 'internal')) {
      return escalate('confidential_exit_escalates');
    }
    return allow('confidential_internal');
  }

  // Fail closed: a class the policy knows but no rule covers denies.
  return deny('no_rule_matched');
}

// ─── Audit ──────────────────────────────────────────────────────────────────
// Append-only JSONL, metadata only: timestamp, claimed requester role,
// sanitized reference, class, action, destination, decision, reason,
// owner-directive flag, purpose-PRESENT (never the purpose text), and
// the policy version. record() returns false when the write fails; the
// server turns that into a deny (US-FW-206 AC12).
function createAuditor(options = {}) {
  const auditPath = options.path
    || process.env.WORF_GATE_AUDIT_PATH
    || DEFAULT_AUDIT_PATH;
  return {
    path: auditPath,
    record(request, decision) {
      const entry = {
        ts: new Date().toISOString(),
        requesterRole: decision.requesterRole,
        dataRef: decision.dataRef,
        dataClass: decision.dataClass,
        action: decision.action,
        destination: decision.destination,
        decision: decision.decision,
        reason: decision.reason,
        ownerDirective: Boolean(decision.ownerDirective),
        purposePresent: Boolean(
          request && typeof request.purpose === 'string' && request.purpose.trim(),
        ),
        policyVersion: decision.policyVersion,
      };
      try {
        fs.mkdirSync(path.dirname(auditPath), { recursive: true });
        fs.appendFileSync(auditPath, JSON.stringify(entry) + '\n');
        return true;
      } catch (e) {
        return false;
      }
    },
    readRecent(limit = 20) {
      try {
        const lines = fs.readFileSync(auditPath, 'utf8').trim().split('\n').filter(Boolean);
        return lines.slice(-limit).map((line) => {
          try { return JSON.parse(line); } catch { return null; }
        }).filter(Boolean);
      } catch (e) {
        return [];
      }
    },
  };
}

module.exports = {
  DEFAULT_POLICY_PATH,
  DEFAULT_AUDIT_PATH,
  UNSTRUCTURED_REF,
  loadPolicy,
  decide,
  createAuditor,
  sanitizeRef,
  canonicalRole,
};
