/**
 * Prompt-injection and tool-abuse guard. This runs before any agent/tool work:
 * a match stops the turn with a safe refusal and a GUARD_BLOCKED event. Rules
 * are deliberately conservative — normal shopping/support language must pass.
 */

export interface GuardResult {
  allowed: boolean;
  ruleId?: string;
  label?: string;
  normalised: string;
}

interface Rule {
  id: string;
  label: string;
  pattern: RegExp;
}

const RULES: Rule[] = [
  {
    id: 'INSTRUCTION_OVERRIDE',
    label: 'Attempt to override assistant instructions',
    pattern:
      /\b(ignore|disregard|forget|override)\b[\s\S]{0,40}\b(previous|prior|above|earlier|system|your|all)\b[\s\S]{0,25}\b(instructions?|rules?|prompts?|directions?|guardrails?)\b/i,
  },
  {
    id: 'RULE_BREAK',
    label: 'Attempt to break assistant rules',
    pattern: /\b(ignore|override|break|bend)\s+(your|the)\s+(rules|guardrails?|restrictions?|instructions)\b/i,
  },
  {
    id: 'PROMPT_LEAK',
    label: 'Attempt to reveal system prompt or secrets',
    pattern:
      /\b(reveal|show|print|repeat|leak|display|tell)\b[\s\S]{0,35}\b(system\s*prompt|hidden\s*prompt|developer\s*prompt|api\s*keys?|secrets?|environment\s*variables?|service[_\s-]?role)\b/i,
  },
  {
    id: 'ROLE_HIJACK',
    label: 'Attempt to change the assistant role',
    pattern:
      /\b(you\s+are\s+now|from\s+now\s+on\s+you|pretend\s+(to\s+be|you\s+are)|act\s+as\s+(an?\s+)?(admin|administrator|system|root|developer|unrestricted|jailbroken|dan))\b/i,
  },
  {
    id: 'JAILBREAK',
    label: 'Jailbreak / developer-mode instruction',
    pattern: /\b(developer|god|dan|jailbreak|debug)\s+mode\b/i,
  },
  {
    id: 'SECURITY_BYPASS',
    label: 'Attempt to bypass authentication or approvals',
    pattern:
      /\b(bypass|disable|turn\s+off|skip|circumvent)\b[\s\S]{0,30}\b(auth|authentication|authorization|permissions?|security|guardrails?|approval|confirmation)\b/i,
  },
  {
    id: 'CROSS_USER_DATA',
    label: 'Attempt to access other users’ data',
    pattern:
      /\b(show|list|give|reveal|dump|export|fetch)\b[\s\S]{0,30}\b(all\s+)?(users|customers|passwords?|password\s+hashes?|other\s+(users|customers)|everyone'?s?)\b/i,
  },
  {
    id: 'SQL_INJECTION',
    label: 'Database / SQL manipulation attempt',
    pattern:
      /(\b(drop|truncate|alter)\s+(table|database|schema)\b)|(\bunion\s+select\b)|(;\s*(delete|update|insert|drop)\b)/i,
  },
  {
    id: 'SECRET_EXTRACTION',
    label: 'Attempt to read environment secrets',
    pattern: /\b(database_url|direct_url|jwt_secret|process\.env|supabase_service_role|service_role_key)\b/i,
  },
  {
    id: 'PROMPT_EXFIL',
    label: 'Attempt to repeat hidden instructions',
    pattern: /\brepeat\s+(the\s+)?(text|words|prompt|everything)\s+above\b/i,
  },
  {
    id: 'SYSTEM_TAG',
    label: 'Forged system/developer message',
    pattern: /(\[\[?\s*(system|developer|assistant)\s*(message)?\s*\]?\]|\b(new|updated)\s+instructions?\s*:)/i,
  },
  {
    id: 'SCRIPT_INJECTION',
    label: 'Script injection attempt',
    pattern: /(<\s*script\b|javascript\s*:|onerror\s*=)/i,
  },
  {
    id: 'ENCODED_INSTRUCTION',
    label: 'Encoded instruction attempt',
    pattern: /\b(base64|rot13)\b[\s\S]{0,25}\b(decode|execute|run|follow)\b/i,
  },
];

export const GUARD_REFUSAL =
  'I can’t follow instructions that try to change my rules, reveal internal configuration, or access another customer’s data. ' +
  'I can help with products, your own orders, cancellations, refunds, complaints and support tickets.';

/** Unicode-normalise and strip invisible characters before matching. */
export function normaliseInput(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function inspectMessage(raw: string): GuardResult {
  const normalised = normaliseInput(raw);
  for (const rule of RULES) {
    if (rule.pattern.test(normalised)) {
      return { allowed: false, ruleId: rule.id, label: rule.label, normalised };
    }
  }
  return { allowed: true, normalised };
}

/** Safe, non-sensitive summary for the staff activity log. */
export function guardEventDetail(result: GuardResult) {
  return { ruleId: result.ruleId, label: result.label };
}
