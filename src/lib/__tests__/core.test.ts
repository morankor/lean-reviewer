import { describe, expect, it } from 'vitest';
import { parseLeanBlocks, tokenizeLeanDocument } from '../leanParser';
import { parseLlmJson, repairLatexJsonEscapes } from '../jsonRepair';
import { exportToLatex, exportToMarkdown } from '../exporter';
import { renderMarkdownWithMath } from '../markdownMath';
import { extractLineSyntaxEntries, lookupGlossary } from '../leanGlossary';
import { runStaticLeanAudit } from '../leanVerify';
import { providerRequiresApiKey } from '../translator';
import { SAMPLE_LEAN_FILES } from '../samples';

describe('Lean 4 structural parser', () => {
  it('extracts imports, module docs, docstrings, lemmas, and theorems with exact lines', () => {
    const sample = SAMPLE_LEAN_FILES.find((s) => s.doc.id === 'sample-euclid')!.doc.content;
    const blocks = parseLeanBlocks(sample);

    const kinds = blocks.map((b) => b.kind);
    expect(kinds).toContain('imports');
    expect(kinds).toContain('module_doc');
    expect(kinds).toContain('lemma');
    expect(kinds).toContain('theorem');

    const lemma = blocks.find((b) => b.name === 'le_of_prime_dvd_factorial');
    expect(lemma).toBeDefined();
    expect(lemma!.docComment).toContain('prime');
    expect(lemma!.startLine).toBeGreaterThan(10);
    expect(lemma!.endLine).toBeGreaterThanOrEqual(lemma!.startLine);

    const thm = blocks.find((b) => b.name === 'exists_infinite_primes');
    expect(thm).toBeDefined();
    expect(thm!.hasProof).toBe(true);
  });

  it('tokenizes Lean keywords, tactics, comments, and math Unicode symbols', () => {
    const code = `theorem foo (n : ℕ) : ∀ x, x = x := by\n  intro x\n  rfl -- done`;
    const lines = tokenizeLeanDocument(code);
    expect(lines).toHaveLength(3);
    expect(lines[0].some((t) => t.kind === 'keyword' && t.text === 'theorem')).toBe(true);
    expect(lines[0].some((t) => t.kind === 'type' && t.text === 'ℕ')).toBe(true);
    expect(lines[0].some((t) => t.kind === 'symbol' && t.text === '∀')).toBe(true);
    expect(lines[1].some((t) => t.kind === 'tactic' && t.text === 'intro')).toBe(true);
    expect(lines[2].some((t) => t.kind === 'comment' && t.text === '-- done')).toBe(true);
  });
});

describe('LLM JSON repair with LaTeX', () => {
  it('preserves LaTeX commands colliding with JSON escapes like \\forall, \\to, \\neq, \\frac, \\mathbb', () => {
    const rawFromLlm = '```json\n{"title": "Test", "statement": "For $\\forall x \\in \\mathbb{N}$, $x \\to \\frac{1}{2}$ and $x \\neq 0$."}\n```';
    const parsed = parseLlmJson<{ title: string; statement: string }>(rawFromLlm);
    expect(parsed.title).toBe('Test');
    expect(parsed.statement).toContain('\\forall');
    expect(parsed.statement).toContain('\\mathbb{N}');
    expect(parsed.statement).toContain('\\to');
    expect(parsed.statement).toContain('\\frac{1}{2}');
    expect(parsed.statement).toContain('\\neq');
  });

  it('keeps real JSON newlines intact while repairing invalid escapes', () => {
    const fixed = repairLatexJsonEscapes('{"text": "Line 1\\nLine 2 with \\lambda x"}');
    const obj = JSON.parse(fixed) as { text: string };
    expect(obj.text).toBe('Line 1\nLine 2 with \\lambda x');
  });
});

describe('Markdown + KaTeX rendering and Exporters', () => {
  it('renders inline and display KaTeX math cleanly including single digits like $1$', () => {
    const html = renderMarkdownWithMath(
      'Let $x_0, x_1 \\in \\mathbb{R}$ and $p \\mid 1$ so $e = $1$. Then\n$$a_1 + a_2 = b_1$$'
    );
    expect(html).toContain('katex');
    expect(html).toContain('math-display');
    expect(html).not.toContain('@@MATHPLACEHOLDER');
    expect(renderMarkdownWithMath('No prime divides $1$.')).not.toContain('$1$');
  });

  it('exports clean Markdown and compilable LaTeX documents', () => {
    const review = SAMPLE_LEAN_FILES.find((s) => s.doc.id === 'sample-euclid')!.precomputedReview.standard!;
    const md = exportToMarkdown(review, 'InfinitudeOfPrimes.lean');
    expect(md).toContain("# Infinitude of Primes (Euclid's Theorem)");
    expect(md).toContain('### Proof');
    expect(md).toContain('L17–L34');

    const tex = exportToLatex(review, 'InfinitudeOfPrimes.lean');
    expect(tex).toContain('\\documentclass[11pt]{article}');
    expect(tex).toContain('\\begin{theorem}');
    expect(tex).toContain('\\begin{proof}');
    expect(tex).toContain('\\end{document}');
  });
});

describe('Lean 4 Syntax Glossary and Static Verifier', () => {
  it('extracts binders, tactics, and Unicode symbols from a Lean 4 line', () => {
    const entries = extractLineSyntaxEntries(
      'lemma le_of_prime {p n : ℕ} (hp : p.Prime) (h : p ∣ n) : p ≤ n := by refine ⟨?_, hp.mp⟩'
    );
    const keys = entries.map((e) => e.key);
    expect(keys).toContain('lemma');
    expect(keys).toContain('{...}');
    expect(keys).toContain('ℕ');
    expect(keys).toContain('∣');
    expect(keys).toContain('by');
    expect(keys).toContain('refine');
    expect(keys).toContain('⟨...⟩');
    expect(keys).toContain('?_');
    expect(keys).toContain('.mp/.mpr');
    expect(lookupGlossary('obtain')?.category).toBe('tactic');
  });

  it('flags sorry, custom axioms, and Nat subtraction while ignoring comments', () => {
    const code = [
      '-- sorry in a comment should be ignored',
      'axiom bogus : False',
      'theorem foo (a b : ℕ) : a - b = 0 := by',
      '  sorry',
    ].join('\n');
    const audit = runStaticLeanAudit(code);
    expect(audit.sorryCount).toBe(1);
    expect(audit.axiomCount).toBe(1);
    expect(audit.natSubWarnings).toBe(1);
    expect(audit.diagnostics).toHaveLength(3);
  });

  it('allows subscription CLIs, Ollama, and localhost OpenAI servers without an API key', () => {
    expect(providerRequiresApiKey('ollama')).toBe(false);
    expect(providerRequiresApiKey('claude_cli')).toBe(false);
    expect(providerRequiresApiKey('codex_cli')).toBe(false);
    expect(providerRequiresApiKey('gemini_cli')).toBe(false);
    expect(providerRequiresApiKey('openai', 'http://localhost:1234/v1')).toBe(false);
    expect(providerRequiresApiKey('openai', 'https://api.openai.com/v1')).toBe(true);
    expect(providerRequiresApiKey('gemini')).toBe(true);
  });
});
