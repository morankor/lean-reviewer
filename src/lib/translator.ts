import {
  AppSettings,
  DetailLevel,
  LeanBlock,
  LineExplanation,
  ProofStep,
  ReviewDocument,
  ReviewSection,
  ReviewSectionKind,
  SemanticAuditReport,
} from '../types';
import { callLlmProvider, loadCachedReview, saveCachedReview } from './bridge';
import { parseLlmJson } from './jsonRepair';
import { parseLeanBlocks } from './leanParser';

interface RawLlmReview {
  title?: string;
  summary?: string;
  sections?: Array<{
    id?: string;
    kind?: string;
    name?: string;
    displayTitle?: string;
    startLine?: number;
    endLine?: number;
    statementMarkdown?: string;
    intuition?: string;
    proofSteps?: Array<{
      id?: string;
      startLine?: number;
      endLine?: number;
      label?: string;
      explanationMarkdown?: string;
    }>;
  }>;
}

const VALID_KINDS = new Set<ReviewSectionKind>([
  'setup',
  'definition',
  'structure',
  'inductive',
  'theorem',
  'lemma',
  'example',
  'axiom',
  'remark',
]);

function normalizeKind(kind?: string): ReviewSectionKind {
  if (!kind) return 'remark';
  const k = kind.toLowerCase().trim();
  if (VALID_KINDS.has(k as ReviewSectionKind)) return k as ReviewSectionKind;
  if (k === 'def' || k === 'abbrev' || k === 'class' || k === 'instance') return 'definition';
  if (k === 'imports' || k === 'module_doc') return 'setup';
  return 'remark';
}

function addLineNumbers(code: string, startLine: number): string {
  return code
    .split('\n')
    .map((line, idx) => `${String(startLine + idx).padStart(4, ' ')} | ${line}`)
    .join('\n');
}

function detailLevelInstructions(level: DetailLevel): string {
  switch (level) {
    case 'overview':
      return `DETAIL LEVEL: OVERVIEW (High-Level Intuition)
- Keep explanations concise and conceptual, aimed at a reader skimming the file to grasp the big picture.
- Summarize imports/setup in 1 brief section (or skip boilerplate).
- For every theorem/lemma/definition, state the mathematical claim cleanly using LaTeX ($...$ / $$...$$), give a crisp 1-sentence intuition, and summarize the proof in 1–2 high-level proofSteps (do NOT walk through individual Lean tactics).`;
    case 'standard':
      return `DETAIL LEVEL: STANDARD (Mathematical Paper / Textbook Style)
- Translate every mathematical definition, structure, inductive type, theorem, lemma, and example into clear, publication-quality mathematical prose with LaTeX ($...$ for inline, $$...$$ for display equations).
- Group proof tactics into logical mathematical proof steps (typically 2–6 steps per proof), each anchored to the exact Lean line range (startLine..endLine) where that argument happens.
- Explain mathematical ideas clearly without unnecessary Lean plumbing, mentioning coercions or helper lemmas only when mathematically helpful.`;
    case 'detailed':
      return `DETAIL LEVEL: LINE-BY-LINE (Pedagogical Walkthrough)
- Explain EVERY declaration, parameter, typeclass constraint, and tactic block in thorough detail so a reader learning Lean 4 or auditing the formalization can follow every single line.
- Break proofs down finely (nearly tactic-by-tactic or short 1–3 line blocks) in proofSteps, explaining both what the Lean tactic does to the proof state and what mathematical deduction it performs.
- Highlight subtle formalization details (implicit arguments, coercions, classical choice, decidability, simp lemmas).`;
  }
}

export function buildSystemPrompt(level: DetailLevel): string {
  return `You are an expert mathematician and Lean 4 formalization reviewer.
Your job is to convert Lean 4 source code into crystal-clear, human-readable mathematical prose in Markdown with LaTeX math, anchored to exact source line numbers for synchronized side-by-side reading.

${detailLevelInstructions(level)}

OUTPUT FORMAT RULES (STRICT):
1. Return ONLY a valid JSON object matching this exact schema (no commentary outside JSON):
{
  "title": "Descriptive mathematical title for this Lean file",
  "summary": "2-4 sentence executive summary of what the file defines and proves (Markdown + LaTeX allowed).",
  "sections": [
    {
      "id": "sec-1",
      "kind": "setup | definition | structure | inductive | theorem | lemma | example | axiom | remark",
      "name": "Exact Lean identifier (or 'Setup' / 'Imports')",
      "displayTitle": "Readable title, e.g., 'Theorem (Infinitude of Primes)'",
      "startLine": 12,
      "endLine": 29,
      "statementMarkdown": "Human-readable mathematical statement in Markdown + LaTeX ($...$ / $$...$$). Do NOT just copy raw Lean code.",
      "intuition": "Optional concise intuitive takeaway (1 sentence).",
      "proofSteps": [
        {
          "id": "step-1-1",
          "startLine": 14,
          "endLine": 18,
          "label": "Short step heading (3-6 words)",
          "explanationMarkdown": "Clear prose + LaTeX explaining this part of the proof."
        }
      ]
    }
  ]
}
2. ACCURATE LINE NUMBERS: Every section's startLine..endLine and every proofStep's startLine..endLine MUST match the line numbers shown in the left margin of the input.
3. MATH FORMATTING: Use standard LaTeX math inside Markdown: $x \\in \\mathbb{N}$ for inline math and $$...$$ on its own lines for display equations. Remember that in JSON strings, EVERY LaTeX backslash MUST be escaped as double backslash (e.g., "\\\\mathbb{N}", "\\\\forall", "\\\\to", "\\\\frac{a}{b}", "\\\\neq").
4. FAITHFULNESS: Never invent theorems or steps not present in the Lean code. If a proof uses \`sorry\` or \`admit\`, explicitly flag that the proof is incomplete (contains \`sorry\`).
5. For definitions/structures/setup without proofs, set "proofSteps": [].`;
}

export function buildChunkPrompt(
  fileName: string,
  chunkBlocks: LeanBlock[],
  contextSummary: string,
  chunkIndex: number,
  totalChunks: number
): string {
  const blockOutline = chunkBlocks
    .map((b) => `- L${b.startLine}–L${b.endLine} [${b.kind}] ${b.name}`)
    .join('\n');

  const numberedCode = chunkBlocks
    .map((b) => addLineNumbers(b.code, b.startLine))
    .join('\n\n');

  const chunkNote =
    totalChunks > 1
      ? `This is chunk ${chunkIndex + 1} of ${totalChunks} from \`${fileName}\`. Context from earlier in the file:\n${contextSummary}\n\n`
      : '';

  return `${chunkNote}File: \`${fileName}\`
Detected top-level blocks:
${blockOutline}

Line-numbered Lean 4 code:
\`\`\`lean
${numberedCode}
\`\`\`

Translate the blocks above into the required JSON review structure.`;
}

/**
 * Splits parsed blocks into chunks of at most maxLines lines so very large
 * Lean files translate reliably and stream into the UI incrementally.
 */
export function chunkLeanBlocks(blocks: LeanBlock[], maxLines = 110): LeanBlock[][] {
  if (blocks.length === 0) return [];
  const chunks: LeanBlock[][] = [];
  let current: LeanBlock[] = [];
  let lineCount = 0;

  for (const block of blocks) {
    const len = block.endLine - block.startLine + 1;
    if (current.length > 0 && lineCount + len > maxLines) {
      chunks.push(current);
      current = [];
      lineCount = 0;
    }
    current.push(block);
    lineCount += len;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

/**
 * Generates an instant offline structural outline before AI translation runs
 * (or when no API key is configured yet).
 */
export function buildInstantOutline(fileName: string, source: string, detailLevel: DetailLevel): ReviewDocument {
  const blocks = parseLeanBlocks(source);
  const sections: ReviewSection[] = blocks.map((b, idx) => {
    const kind = normalizeKind(b.kind);
    const titlePrefix =
      kind === 'theorem'
        ? 'Theorem'
        : kind === 'lemma'
          ? 'Lemma'
          : kind === 'definition'
            ? 'Definition'
            : kind === 'structure'
              ? 'Structure'
              : kind === 'inductive'
                ? 'Inductive Type'
                : kind === 'example'
                  ? 'Example'
                  : kind === 'axiom'
                    ? 'Axiom'
                    : 'Setup';

    const displayTitle =
      b.kind === 'imports'
        ? 'Module Imports'
        : b.kind === 'module_doc'
          ? 'Module Documentation'
          : b.kind === 'setup'
            ? b.name
            : `${titlePrefix}: \`${b.name}\``;

    const statementParts: string[] = [];
    if (b.docComment) {
      statementParts.push(b.docComment);
    }
    if (b.kind !== 'module_doc') {
      statementParts.push(`\`\`\`lean\n${b.signature}\n\`\`\``);
    }

    return {
      id: `outline-${idx + 1}`,
      kind,
      name: b.name,
      displayTitle,
      startLine: b.startLine,
      endLine: b.endLine,
      statementMarkdown: statementParts.join('\n\n'),
      intuition: b.docComment
        ? undefined
        : 'Click "Translate with AI" to generate human-readable mathematical prose and proof explanations.',
      proofSteps: [],
    };
  });

  const declCount = blocks.filter((b) =>
    ['theorem', 'lemma', 'definition', 'structure', 'inductive', 'example'].includes(b.kind)
  ).length;

  return {
    title: fileName.replace(/\.lean$/i, ''),
    summary: `Structural outline of \`${fileName}\` (${blocks.length} blocks, ${declCount} mathematical declarations). Click **Translate with AI** to convert the Lean 4 statements and tactic proofs into readable mathematical prose with LaTeX.`,
    detailLevel,
    provider: 'outline',
    generatedAt: new Date().toISOString(),
    sections,
  };
}

export async function computeCacheKey(
  source: string,
  detailLevel: DetailLevel,
  provider: string,
  model: string
): Promise<string> {
  const input = `${provider}|${model}|${detailLevel}|${source}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = new TextEncoder().encode(input);
    const hash = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 32);
  }
  // Simple FNV-1a fallback for non-secure contexts
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16)}`;
}

function sanitizeSections(
  rawSections: RawLlmReview['sections'],
  totalLines: number,
  chunkIndex: number
): ReviewSection[] {
  if (!Array.isArray(rawSections)) return [];
  return rawSections.map((sec, idx) => {
    const startLine = Math.max(1, Math.min(totalLines, Number(sec.startLine) || 1));
    const endLine = Math.max(startLine, Math.min(totalLines, Number(sec.endLine) || startLine));
    const secId = `c${chunkIndex}-sec-${idx + 1}`;
    const proofSteps: ProofStep[] = Array.isArray(sec.proofSteps)
      ? sec.proofSteps
          .filter((s) => s && (s.explanationMarkdown || s.label))
          .map((s, sIdx) => {
            const sStart = Math.max(startLine, Math.min(endLine, Number(s.startLine) || startLine));
            const sEnd = Math.max(sStart, Math.min(endLine, Number(s.endLine) || sStart));
            return {
              id: `${secId}-step-${sIdx + 1}`,
              startLine: sStart,
              endLine: sEnd,
              label: (s.label || `Step ${sIdx + 1}`).trim(),
              explanationMarkdown: (s.explanationMarkdown || '').trim(),
            };
          })
      : [];

    return {
      id: secId,
      kind: normalizeKind(sec.kind),
      name: (sec.name || `Declaration ${idx + 1}`).trim(),
      displayTitle: (sec.displayTitle || sec.name || `Section ${idx + 1}`).trim(),
      startLine,
      endLine,
      statementMarkdown: (sec.statementMarkdown || '').trim(),
      intuition: sec.intuition?.trim() || undefined,
      proofSteps,
    };
  });
}

export interface TranslateOptions {
  fileName: string;
  source: string;
  settings: AppSettings;
  detailLevel: DetailLevel;
  forceRefresh?: boolean;
  signal?: AbortSignal;
  onProgress?: (info: { currentChunk: number; totalChunks: number; partialDoc?: ReviewDocument }) => void;
}

export function providerRequiresApiKey(provider: AppSettings['provider'], baseUrl?: string): boolean {
  if (
    provider === 'ollama' ||
    provider === 'claude_cli' ||
    provider === 'codex_cli' ||
    provider === 'gemini_cli'
  ) {
    return false;
  }
  if (provider === 'openai' && baseUrl) {
    const lower = baseUrl.trim().toLowerCase();
    if (
      lower.startsWith('http://localhost') ||
      lower.startsWith('http://127.0.0.1') ||
      lower.startsWith('http://[::1]')
    ) {
      return false;
    }
  }
  return true;
}

export function isCliProvider(provider: AppSettings['provider']): boolean {
  return provider === 'claude_cli' || provider === 'codex_cli' || provider === 'gemini_cli';
}

export async function translateLeanFile(opts: TranslateOptions): Promise<ReviewDocument> {
  const { fileName, source, settings, detailLevel, forceRefresh, signal, onProgress } = opts;
  const provider = settings.provider;
  const providerCfg = settings.providers[provider];

  if (providerRequiresApiKey(provider, providerCfg.baseUrl) && !providerCfg.apiKey.trim()) {
    throw new Error(
      `No API key configured for ${provider.toUpperCase()}. Open Settings (⌘,) to add your key, choose a Subscription CLI, or switch to local Ollama.`
    );
  }

  const cacheKey = await computeCacheKey(source, detailLevel, provider, providerCfg.model);
  if (!forceRefresh) {
    const cached = await loadCachedReview(cacheKey);
    if (cached) {
      return cached;
    }
  }

  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const totalLines = lines.length;
  const blocks = parseLeanBlocks(source);
  const chunks =
    blocks.length > 0
      ? chunkLeanBlocks(blocks, 110)
      : [
          [
            {
              id: 'block-1',
              kind: 'other' as const,
              keyword: 'code',
              name: fileName,
              startLine: 1,
              endLine: totalLines,
              code: source,
              signature: fileName,
              hasProof: false,
            },
          ],
        ];

  const systemPrompt = buildSystemPrompt(detailLevel);
  const allSections: ReviewSection[] = [];
  let docTitle = fileName.replace(/\.lean$/i, '');
  let docSummary = '';
  const contextParts: string[] = [];

  for (let i = 0; i < chunks.length; i++) {
    if (signal?.aborted) {
      throw new Error('Translation cancelled.');
    }
    onProgress?.({ currentChunk: i + 1, totalChunks: chunks.length });

    const userPrompt = buildChunkPrompt(
      fileName,
      chunks[i],
      contextParts.join('\n') || '(start of file)',
      i,
      chunks.length
    );

    const requestId = `tr-${Date.now()}-${i}`;
    const response = await callLlmProvider(
      {
        requestId,
        provider,
        apiKey: providerCfg.apiKey.trim(),
        model: providerCfg.model.trim(),
        baseUrl: providerCfg.baseUrl?.trim(),
        systemPrompt,
        userPrompt,
        jsonMode: provider !== 'anthropic' && !isCliProvider(provider),
      },
      signal
    );

    const parsed = parseLlmJson<RawLlmReview>(response.text);
    if (i === 0) {
      if (parsed.title) docTitle = parsed.title.trim();
      if (parsed.summary) docSummary = parsed.summary.trim();
    } else if (parsed.summary && !docSummary) {
      docSummary = parsed.summary.trim();
    }

    const chunkSections = sanitizeSections(parsed.sections, totalLines, i);
    allSections.push(...chunkSections);

    for (const s of chunkSections) {
      contextParts.push(`- ${s.displayTitle} (${s.name}, L${s.startLine}–L${s.endLine})`);
    }

    const partialDoc: ReviewDocument = {
      title: docTitle,
      summary: docSummary,
      detailLevel,
      provider,
      model: providerCfg.model,
      generatedAt: new Date().toISOString(),
      sections: [...allSections],
    };

    onProgress?.({
      currentChunk: i + 1,
      totalChunks: chunks.length,
      partialDoc,
    });
  }

  const finalDoc: ReviewDocument = {
    title: docTitle,
    summary: docSummary,
    detailLevel,
    provider,
    model: providerCfg.model,
    generatedAt: new Date().toISOString(),
    sections: allSections,
  };

  await saveCachedReview(cacheKey, finalDoc);
  return finalDoc;
}

/**
 * Explains a single Lean 4 line (its syntax constructs, implicit arguments, tactics,
 * and estimated proof state before & after), optionally answering a specific user question.
 */
export async function explainLeanLineWithAi(opts: {
  fileName: string;
  source: string;
  lineNumber: number;
  question?: string;
  settings: AppSettings;
  signal?: AbortSignal;
}): Promise<LineExplanation> {
  const { fileName, source, lineNumber, question, settings, signal } = opts;
  const provider = settings.provider;
  const cfg = settings.providers[provider];

  if (providerRequiresApiKey(provider, cfg.baseUrl) && !cfg.apiKey.trim()) {
    throw new Error(
      `No API key configured for ${provider.toUpperCase()}. Open Settings (⌘,) to add your key, choose a Subscription CLI, or switch to local Ollama.`
    );
  }

  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const targetLine = lines[lineNumber - 1] ?? '';
  const windowStart = Math.max(1, lineNumber - 25);
  const windowEnd = Math.min(lines.length, lineNumber + 15);
  const numberedContext = lines
    .slice(windowStart - 1, windowEnd)
    .map((l, idx) => {
      const n = windowStart + idx;
      const marker = n === lineNumber ? '>>>' : '   ';
      return `${marker} ${String(n).padStart(4, ' ')} | ${l}`;
    })
    .join('\n');

  const systemPrompt = `You are a patient, crystal-clear Lean 4 tutor helping a reader understand Lean 4 syntax, tactics, and proof states.
Return ONLY a valid JSON object matching this schema:
{
  "summary": "Clear explanation (Markdown + LaTeX allowed) of what this line does both syntactically in Lean 4 and mathematically.",
  "syntaxBreakdown": [
    { "snippet": "exact Lean token or syntax piece from the line", "meaning": "What this Lean 4 syntax/tactic/binder means here." }
  ],
  "goalBefore": "Optional concise Lean-style proof state before this line (or omit if not inside a tactic proof).",
  "goalAfter": "Optional concise Lean-style proof state after this line (or omit if not inside a tactic proof).",
  "tip": "Optional short Lean 4 learning tip or verification pitfall to remember."
}
Remember to double-escape every LaTeX backslash inside JSON strings (e.g. "\\\\forall", "\\\\mathbb{N}", "\\\\to").`;

  const userPrompt = `File: \`${fileName}\`
Focus on line ${lineNumber} (marked with >>>):
\`\`\`lean
${numberedContext}
\`\`\`
${question ? `\nSpecific question from the reader: ${question}` : '\nExplain the Lean 4 syntax on line ' + lineNumber + ' and how it transforms the proof/type state.'}`;

  const response = await callLlmProvider(
    {
      requestId: `explain-${Date.now()}`,
      provider,
      apiKey: cfg.apiKey.trim(),
      model: cfg.model.trim(),
      baseUrl: cfg.baseUrl?.trim(),
      systemPrompt,
      userPrompt,
      jsonMode: provider !== 'anthropic' && !isCliProvider(provider),
    },
    signal
  );

  const parsed = parseLlmJson<{
    summary?: string;
    syntaxBreakdown?: Array<{ snippet?: string; meaning?: string }>;
    goalBefore?: string;
    goalAfter?: string;
    tip?: string;
  }>(response.text);

  return {
    lineNumber,
    lineCode: targetLine,
    question,
    summary: (parsed.summary || 'Explanation unavailable.').trim(),
    syntaxBreakdown: Array.isArray(parsed.syntaxBreakdown)
      ? parsed.syntaxBreakdown
          .filter((b) => b && (b.snippet || b.meaning))
          .map((b) => ({
            snippet: (b.snippet || '').trim(),
            meaning: (b.meaning || '').trim(),
          }))
      : [],
    goalBefore: parsed.goalBefore?.trim() || undefined,
    goalAfter: parsed.goalAfter?.trim() || undefined,
    tip: parsed.tip?.trim() || undefined,
  };
}

/**
 * Runs a semantic formalization audit via AI to check whether Lean 4 statements
 * faithfully capture the mathematical claims without subtle Lean pitfalls.
 */
export async function runSemanticAuditWithAi(opts: {
  fileName: string;
  source: string;
  settings: AppSettings;
  signal?: AbortSignal;
}): Promise<SemanticAuditReport> {
  const { fileName, source, settings, signal } = opts;
  const provider = settings.provider;
  const cfg = settings.providers[provider];

  if (providerRequiresApiKey(provider, cfg.baseUrl) && !cfg.apiKey.trim()) {
    throw new Error(
      `No API key configured for ${provider.toUpperCase()}. Open Settings (⌘,) to add your key, choose a Subscription CLI, or switch to local Ollama.`
    );
  }

  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const numbered = addLineNumbers(source, 1);

  const systemPrompt = `You are a rigorous formal verification auditor for Lean 4.
Your job is to inspect a Lean 4 file and verify whether the formal statements genuinely match the claimed mathematics, catching classic formalization bugs:
- Incomplete proofs (\`sorry\`, \`admit\`) or unproven \`axiom\`s
- Vacuous or overly restrictive hypotheses (e.g., contradictory assumptions)
- Lean-specific arithmetic edge cases: truncated \`ℕ\` subtraction (\`a - b = 0\` when \`a ≤ b\`), total division by zero (\`x / 0 = 0\`), integer division rounding
- Weakened conclusions or mismatched definitions compared to docstrings/comments
- Missing non-degeneracy assumptions or unintended coercions

Return ONLY valid JSON:
{
  "overallVerdict": "sound | warnings | issues",
  "summary": "2-3 sentence overall verification verdict.",
  "items": [
    {
      "id": "audit-1",
      "severity": "pass | warning | issue",
      "title": "Short finding title",
      "startLine": 12,
      "endLine": 15,
      "explanationMarkdown": "Clear explanation (Markdown + LaTeX) of what was verified or what potential pitfall exists."
    }
  ]
}
Include at least one "pass" check for faithfully formalized theorems as well as any "warning" or "issue" items. Double-escape LaTeX backslashes in JSON.`;

  const userPrompt = `Audit this Lean 4 file (\`${fileName}\`) for formalization soundness and faithfulness:\n\`\`\`lean\n${numbered}\n\`\`\``;

  const response = await callLlmProvider(
    {
      requestId: `audit-${Date.now()}`,
      provider,
      apiKey: cfg.apiKey.trim(),
      model: cfg.model.trim(),
      baseUrl: cfg.baseUrl?.trim(),
      systemPrompt,
      userPrompt,
      jsonMode: provider !== 'anthropic' && !isCliProvider(provider),
    },
    signal
  );

  const parsed = parseLlmJson<{
    overallVerdict?: string;
    summary?: string;
    items?: Array<{
      id?: string;
      severity?: string;
      title?: string;
      startLine?: number;
      endLine?: number;
      explanationMarkdown?: string;
    }>;
  }>(response.text);

  const verdict =
    parsed.overallVerdict === 'issues' || parsed.overallVerdict === 'warnings'
      ? parsed.overallVerdict
      : 'sound';

  return {
    overallVerdict: verdict,
    summary: (parsed.summary || 'Audit complete.').trim(),
    items: Array.isArray(parsed.items)
      ? parsed.items.map((it, idx) => {
          const s = Math.max(1, Math.min(lines.length, Number(it.startLine) || 1));
          const e = Math.max(s, Math.min(lines.length, Number(it.endLine) || s));
          const sev =
            it.severity === 'issue' || it.severity === 'warning' ? it.severity : 'pass';
          return {
            id: it.id || `audit-${idx + 1}`,
            severity: sev,
            title: (it.title || `Check ${idx + 1}`).trim(),
            startLine: s,
            endLine: e,
            explanationMarkdown: (it.explanationMarkdown || '').trim(),
          };
        })
      : [],
    generatedAt: new Date().toISOString(),
    model: cfg.model,
  };
}
