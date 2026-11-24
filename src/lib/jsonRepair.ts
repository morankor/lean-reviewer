/**
 * Extracts and repairs JSON returned by LLMs, paying special attention to
 * LaTeX commands inside JSON strings (e.g. \forall, \to, \neq, \frac, \mathbb, \beta, \rho)
 * that LLMs frequently emit with a single backslash.
 */

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*\n([\s\S]*?)\n?```$/i);
  if (fenceMatch) {
    return fenceMatch[1].trim();
  }
  // Find outermost JSON object
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

/**
 * Repairs unescaped backslashes inside JSON string literals.
 * Specifically:
 * - Invalid JSON escape sequences like \m (\mathbb), \l (\lambda), \s (\sum), \c (\cdot), \{, \}
 * - Ambiguous LaTeX sequences that collide with valid JSON escapes (\t -> \to/\theta/\times/\text,
 *   \f -> \forall/\frac, \n -> \neq/\neg/\nabla/\nu/\notin, \r -> \rightarrow/\rho/\rangle,
 *   \b -> \beta/\binom/\big/\mathbb) when followed by LaTeX command letters!
 */
export function repairLatexJsonEscapes(jsonStr: string): string {
  let out = '';
  let inString = false;
  let i = 0;

  while (i < jsonStr.length) {
    const ch = jsonStr[i];

    if (!inString) {
      out += ch;
      if (ch === '"') inString = true;
      i++;
      continue;
    }

    // Inside a JSON string literal
    if (ch === '"') {
      inString = false;
      out += ch;
      i++;
      continue;
    }

    if (ch === '\\' && i + 1 < jsonStr.length) {
      const next = jsonStr[i + 1];

      // Already properly escaped backslash -> preserve as-is
      if (next === '\\') {
        out += '\\\\';
        i += 2;
        continue;
      }

      // Standard quote or slash escape
      if (next === '"' || next === '/') {
        out += '\\' + next;
        i += 2;
        continue;
      }

      // Unicode escape \uXXXX
      if (next === 'u' && /^[0-9a-fA-F]{4}$/.test(jsonStr.slice(i + 2, i + 6))) {
        out += jsonStr.slice(i, i + 6);
        i += 6;
        continue;
      }

      // Colliding escapes: \t, \f, \n, \r, \b
      // If followed by alphabetic characters forming a known LaTeX command (e.g. \forall, \frac, \to, \theta, \times, \text, \neq, \neg, \rightarrow, \beta, \binom),
      // double-escape the backslash so it becomes literal \forall instead of form-feed + orall!
      const lookahead = jsonStr.slice(i + 1, i + 14);
      const isLatexCollision =
        (next === 'f' && /^f(?:orall|rac|lat|rown|loor)\b/.test(lookahead)) ||
        (next === 't' && /^t(?:o|heta|imes|ext|extbf|extit|extrm|au|op|riangle|ilde|herefore)\b/.test(lookahead)) ||
        (next === 'n' && /^n(?:eq|eg|abla|u|otin|mid|less|gtr|leq|geq|sim|subset|i|atural)\b/.test(lookahead)) ||
        (next === 'r' && /^r(?:ightarrow|ho|angle|ceil|floor|m|ight|atio)\b/.test(lookahead)) ||
        (next === 'b' && /^b(?:eta|inom|ig|igl|igr|igg|f|m|oldsymbol|ot|oxed|ar|ackslash)\b/.test(lookahead));

      if (isLatexCollision) {
        out += '\\\\' + next;
        i += 2;
        continue;
      }

      // Regular valid JSON control escape (\n, \t, \r, \b, \f)
      if (next === 'n' || next === 'r' || next === 't' || next === 'b' || next === 'f') {
        out += '\\' + next;
        i += 2;
        continue;
      }

      // Any other backslash (like \mathbb, \lambda, \alpha, \in, \sum, \{, \}, \[, \], \,) is NOT a valid JSON escape
      out += '\\\\' + next;
      i += 2;
      continue;
    }

    // Raw unescaped newline inside a JSON string
    if (ch === '\n') {
      out += '\\n';
      i++;
      continue;
    }
    if (ch === '\r') {
      i++;
      continue;
    }

    out += ch;
    i++;
  }

  return out;
}

/**
 * Post-processes parsed string fields to rescue any LaTeX commands that were
 * already interpreted as control chars (\f -> \forall, \t -> \to, \b -> \beta)
 * by a model that returned valid JSON with accidental single-escaped LaTeX.
 */
function rescueControlCharsInLatex(str: string): string {
  return str
    .replace(/\f(orall|rac|lat|loor)/g, '\\f$1')
    .replace(/\t(o\b|heta|imes|ext|au|op|ilde|herefore)/g, '\\t$1')
    .replace(/\x08(eta|inom|ig|oxed|ar|ackslash|oldsymbol|ot\b)/g, '\\b$1')
    .replace(/\r(ightarrow|ho|angle|ceil|floor|ight\b)/g, '\\r$1');
}

function deepRescue(value: unknown): unknown {
  if (typeof value === 'string') return rescueControlCharsInLatex(value);
  if (Array.isArray(value)) return value.map(deepRescue);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = deepRescue(v);
    }
    return out;
  }
  return value;
}

export function parseLlmJson<T = unknown>(raw: string): T {
  const cleaned = stripMarkdownFences(raw);

  // First try repairing ambiguous LaTeX escapes before JSON.parse so \to, \forall etc. don't get mangled
  const repaired = repairLatexJsonEscapes(cleaned);
  try {
    return deepRescue(JSON.parse(repaired)) as T;
  } catch {
    // Fallback: try raw JSON.parse directly
    try {
      return deepRescue(JSON.parse(cleaned)) as T;
    } catch (err) {
      throw new Error(
        `Could not parse AI response as JSON: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }
}
