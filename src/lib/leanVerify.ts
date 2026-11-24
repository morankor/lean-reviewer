import { LeanDiagnostic } from '../types';

export interface StaticAuditSummary {
  sorryCount: number;
  axiomCount: number;
  unsafeCount: number;
  natSubWarnings: number;
  diagnostics: LeanDiagnostic[];
}

/**
 * Instant, deterministic static verification checks on Lean 4 source code.
 * Catches `sorry`, `admit`, `axiom`, `unsafe`, and common formalization pitfalls
 * like truncated subtraction on `ℕ`.
 */
export function runStaticLeanAudit(source: string): StaticAuditSummary {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const diagnostics: LeanDiagnostic[] = [];
  let sorryCount = 0;
  let axiomCount = 0;
  let unsafeCount = 0;
  let natSubWarnings = 0;

  let blockCommentDepth = 0;
  const usesNat = source.includes('ℕ') || /\bNat\b/.test(source);

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const lineNum = i + 1;

    // Strip comments accurately while preserving column positions where practical
    let activeCode = '';
    let j = 0;
    while (j < raw.length) {
      if (blockCommentDepth > 0) {
        if (raw[j] === '/' && raw[j + 1] === '-') {
          blockCommentDepth++;
          j += 2;
        } else if (raw[j] === '-' && raw[j + 1] === '/') {
          blockCommentDepth--;
          j += 2;
        } else {
          j++;
        }
        continue;
      }
      if (raw[j] === '/' && raw[j + 1] === '-') {
        blockCommentDepth = 1;
        j += 2;
        continue;
      }
      if (raw[j] === '-' && raw[j + 1] === '-') {
        break;
      }
      activeCode += raw[j];
      j++;
    }

    if (!activeCode.trim()) continue;

    // 1. Check for `sorry` or `admit`
    const sorryMatch = activeCode.match(/\b(sorry|admit)\b/);
    if (sorryMatch) {
      sorryCount++;
      diagnostics.push({
        line: lineNum,
        column: (sorryMatch.index ?? 0) + 1,
        severity: 'warning',
        message: `Unproven placeholder \`${sorryMatch[1]}\` — proof is incomplete and not yet verified.`,
        source: 'static',
      });
    }

    // 2. Check for `axiom` declarations
    const axiomMatch = activeCode.match(/^\s*(?:private\s+|protected\s+)?axiom\b/);
    if (axiomMatch) {
      axiomCount++;
      diagnostics.push({
        line: lineNum,
        column: (axiomMatch.index ?? 0) + 1,
        severity: 'warning',
        message: 'Custom `axiom` introduced without proof. Audit carefully to ensure soundness.',
        source: 'static',
      });
    }

    // 3. Check for `unsafe` or `implemented_by`
    const unsafeMatch = activeCode.match(/\b(unsafe|implemented_by)\b/);
    if (unsafeMatch) {
      unsafeCount++;
      diagnostics.push({
        line: lineNum,
        column: (unsafeMatch.index ?? 0) + 1,
        severity: 'warning',
        message: `Uses \`${unsafeMatch[1]}\`, which bypasses parts of Lean's kernel soundness checks.`,
        source: 'static',
      });
    }

    // 4. Subtle Lean pitfall: subtraction `-` in files working over ℕ
    if (
      usesNat &&
      /\s-\s/.test(activeCode) &&
      !activeCode.includes('ℝ') &&
      !activeCode.includes('ℤ') &&
      !activeCode.includes('ℚ') &&
      !activeCode.includes('Real') &&
      !activeCode.includes('Int')
    ) {
      natSubWarnings++;
      const col = activeCode.indexOf(' - ') + 2;
      diagnostics.push({
        line: lineNum,
        column: Math.max(1, col),
        severity: 'info',
        message:
          'Subtraction on `ℕ` is truncated at 0 (`a - b = 0` whenever `a ≤ b`). Verify the minuend is ≥ the subtrahend.',
        source: 'static',
      });
    }
  }

  return {
    sorryCount,
    axiomCount,
    unsafeCount,
    natSubWarnings,
    diagnostics,
  };
}
