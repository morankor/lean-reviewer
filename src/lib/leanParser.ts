import { LeanBlock, LeanBlockKind } from '../types';

export type TokenKind =
  | 'plain'
  | 'keyword'
  | 'tactic'
  | 'type'
  | 'comment'
  | 'doc'
  | 'string'
  | 'number'
  | 'symbol'
  | 'attribute';

export interface CodeToken {
  kind: TokenKind;
  text: string;
}

const DECL_KEYWORDS = new Set([
  'theorem',
  'lemma',
  'def',
  'abbrev',
  'structure',
  'inductive',
  'class',
  'instance',
  'example',
  'axiom',
  'opaque',
  'constant',
  'mutual',
]);

const SETUP_KEYWORDS = new Set([
  'import',
  'namespace',
  'end',
  'section',
  'open',
  'variable',
  'universe',
  'notation',
  'infix',
  'infixl',
  'infixr',
  'prefix',
  'postfix',
  'macro',
  'syntax',
  'elab',
  'set_option',
  'attribute',
  'export',
]);

const MODIFIERS = new Set([
  'private',
  'protected',
  'noncomputable',
  'partial',
  'unsafe',
  'scoped',
  'local',
  'nonrec',
  'meta',
]);

const LEAN_KEYWORDS = new Set([
  ...DECL_KEYWORDS,
  ...SETUP_KEYWORDS,
  ...MODIFIERS,
  'by',
  'where',
  'with',
  'match',
  'if',
  'then',
  'else',
  'let',
  'have',
  'show',
  'from',
  'fun',
  'do',
  'return',
  'for',
  'in',
  'deriving',
  'extends',
  'calc',
  'suffices',
  'obtain',
  'at',
  'using',
  'as',
  'sorry',
  'admit',
  'true',
  'false',
]);

const LEAN_TACTICS = new Set([
  'intro',
  'intros',
  'rintro',
  'rcases',
  'cases',
  'induction',
  'exact',
  'apply',
  'refine',
  'rw',
  'rewrite',
  'simp',
  'simp_all',
  'dsimp',
  'ring',
  'ring_nf',
  'linarith',
  'nlinarith',
  'omega',
  'norm_num',
  'norm_cast',
  'push_neg',
  'contrapose',
  'by_contra',
  'by_cases',
  'constructor',
  'use',
  'existsi',
  'left',
  'right',
  'split',
  'exfalso',
  'contradiction',
  'trivial',
  'rfl',
  'congr',
  'ext',
  'funext',
  'aesop',
  'tauto',
  'decide',
  'positivity',
  'field_simp',
  'gcongr',
  'specialize',
  'revert',
  'clear',
  'rename_i',
  'subst',
  'injection',
  'casesm',
  'change',
  'unfold',
  'delta',
  'assumption',
  'done',
  'try',
  'repeat',
  'all_goals',
  'first',
  'focus',
  'swap',
]);

const LEAN_TYPES = new Set([
  'Prop',
  'Type',
  'Sort',
  'Nat',
  'Int',
  'Rat',
  'Real',
  'Complex',
  'Bool',
  'String',
  'Char',
  'List',
  'Array',
  'Option',
  'Fin',
  'Set',
  'Finset',
  'Group',
  'Ring',
  'Field',
  'Monoid',
  'AddGroup',
  'CommRing',
  'Module',
  'TopologicalSpace',
  'MetricSpace',
  'ℕ',
  'ℤ',
  'ℚ',
  'ℝ',
  'ℂ',
]);

function mapKeywordToKind(keyword: string): LeanBlockKind {
  switch (keyword) {
    case 'import':
      return 'imports';
    case 'theorem':
      return 'theorem';
    case 'lemma':
      return 'lemma';
    case 'def':
    case 'abbrev':
    case 'opaque':
    case 'constant':
      return 'definition';
    case 'structure':
      return 'structure';
    case 'inductive':
      return 'inductive';
    case 'class':
      return 'class';
    case 'instance':
      return 'instance';
    case 'example':
      return 'example';
    case 'axiom':
      return 'axiom';
    default:
      return SETUP_KEYWORDS.has(keyword) ? 'setup' : 'other';
  }
}

interface LineMeta {
  index: number; // 1-based
  raw: string;
  trimmed: string;
  indent: number;
  inBlockCommentBefore: boolean;
  inBlockCommentAfter: boolean;
  isModuleDocStart: boolean;
  isDocCommentStart: boolean;
  isAttribute: boolean;
  declKeyword?: string;
  declName?: string;
  isSetupLine: boolean;
}

function stripLeadingModifiersAndAttrs(trimmed: string): string {
  let s = trimmed;
  while (true) {
    if (s.startsWith('@[')) {
      const close = s.indexOf(']');
      if (close !== -1) {
        s = s.slice(close + 1).trimStart();
        continue;
      }
      break;
    }
    const m = s.match(/^([a-z_]+)\b\s*/);
    if (m && MODIFIERS.has(m[1])) {
      s = s.slice(m[0].length);
      continue;
    }
    break;
  }
  return s;
}

function extractDeclInfo(trimmed: string): { keyword: string; name: string } | null {
  const rest = stripLeadingModifiersAndAttrs(trimmed);
  const m = rest.match(/^([a-z_]+)\b(.*)$/);
  if (!m) return null;
  const kw = m[1];
  if (!DECL_KEYWORDS.has(kw)) return null;
  const after = m[2].trim();
  if (kw === 'example') {
    return { keyword: kw, name: 'example' };
  }
  const nameMatch = after.match(/^([A-Za-z0-9_'α-ωΑ-Ωℕℤℚℝℂ.]+)/);
  const name = nameMatch ? nameMatch[1] : kw;
  return { keyword: kw, name };
}

function extractSetupKeyword(trimmed: string): string | null {
  const rest = stripLeadingModifiersAndAttrs(trimmed);
  const m = rest.match(/^([a-z_]+)\b/);
  if (!m) return null;
  return SETUP_KEYWORDS.has(m[1]) ? m[1] : null;
}

function updateCommentDepth(line: string, depth: number): number {
  let d = depth;
  let inString = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    const next = line[i + 1];
    if (d === 0) {
      if (ch === '"' && line[i - 1] !== '\\') {
        inString = !inString;
        continue;
      }
      if (!inString && ch === '-' && next === '-') {
        break; // line comment
      }
      if (!inString && ch === '/' && next === '-') {
        d++;
        i++;
        continue;
      }
    } else {
      if (ch === '/' && next === '-') {
        d++;
        i++;
      } else if (ch === '-' && next === '/') {
        d = Math.max(0, d - 1);
        i++;
      }
    }
  }
  return d;
}

/**
 * Parses Lean 4 source into logical top-level blocks with exact 1-based line ranges.
 */
export function parseLeanBlocks(source: string): LeanBlock[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const metas: LineMeta[] = [];
  let commentDepth = 0;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    const indent = raw.length - raw.trimStart().length;
    const inBefore = commentDepth > 0;
    const isModuleDocStart = !inBefore && trimmed.startsWith('/-!');
    const isDocCommentStart = !inBefore && trimmed.startsWith('/--');
    const nextDepth = updateCommentDepth(raw, commentDepth);

    let declKeyword: string | undefined;
    let declName: string | undefined;
    let isSetupLine = false;
    let isAttribute = false;

    if (!inBefore && indent === 0 && trimmed.length > 0 && !trimmed.startsWith('--') && !trimmed.startsWith('/-')) {
      const decl = extractDeclInfo(trimmed);
      if (decl) {
        declKeyword = decl.keyword;
        declName = decl.name;
      } else if (trimmed.startsWith('@[')) {
        isAttribute = true;
      } else {
        const setupKw = extractSetupKeyword(trimmed);
        if (setupKw) {
          isSetupLine = true;
        }
      }
    }

    metas.push({
      index: i + 1,
      raw,
      trimmed,
      indent,
      inBlockCommentBefore: inBefore,
      inBlockCommentAfter: nextDepth > 0,
      isModuleDocStart,
      isDocCommentStart,
      isAttribute,
      declKeyword,
      declName,
      isSetupLine,
    });
    commentDepth = nextDepth;
  }

  const blocks: LeanBlock[] = [];
  let i = 0;
  let blockCounter = 0;

  const pushBlock = (
    kind: LeanBlockKind,
    keyword: string,
    name: string,
    startIdx: number,
    endIdx: number,
    docComment?: string
  ) => {
    // Trim trailing blank lines from block range while keeping at least startIdx
    let end = endIdx;
    while (end > startIdx && metas[end].trimmed === '') {
      end--;
    }
    const code = lines.slice(startIdx, end + 1).join('\n');
    if (code.trim().length === 0) return;
    blockCounter++;
    const hasProof = /\bby\b/.test(code) || /:=/.test(code);
    const sigLines: string[] = [];
    for (let k = startIdx; k <= end; k++) {
      const t = metas[k].trimmed;
      if (t.startsWith('/--') || t.startsWith('/-!')) continue;
      sigLines.push(metas[k].raw);
      if (t.includes(':=') || t.endsWith('where') || sigLines.length >= 4) break;
    }
    const signature = sigLines
      .join(' ')
      .replace(/:=.*$/, '')
      .replace(/\s+/g, ' ')
      .trim();

    blocks.push({
      id: `block-${blockCounter}`,
      kind,
      keyword,
      name,
      startLine: startIdx + 1,
      endLine: end + 1,
      code,
      docComment,
      signature: signature || name,
      hasProof,
    });
  };

  while (i < metas.length) {
    const m = metas[i];

    // Skip blank lines and standalone single-line comments between top-level blocks
    if (m.trimmed === '') {
      i++;
      continue;
    }

    // Group consecutive imports
    if (!m.inBlockCommentBefore && m.indent === 0 && m.trimmed.startsWith('import ')) {
      const start = i;
      while (
        i + 1 < metas.length &&
        (metas[i + 1].trimmed.startsWith('import ') || metas[i + 1].trimmed === '')
      ) {
        if (metas[i + 1].trimmed === '') {
          // peek ahead to see if another import follows
          let peek = i + 2;
          while (peek < metas.length && metas[peek].trimmed === '') peek++;
          if (peek < metas.length && metas[peek].trimmed.startsWith('import ')) {
            i++;
            continue;
          }
          break;
        }
        i++;
      }
      pushBlock('imports', 'import', 'Imports', start, i);
      i++;
      continue;
    }

    // Module doc /-! ... -/
    if (m.isModuleDocStart) {
      const start = i;
      while (i < metas.length && metas[i].inBlockCommentAfter) {
        i++;
      }
      const docText = lines
        .slice(start, i + 1)
        .join('\n')
        .replace(/^\/-!\s*/, '')
        .replace(/-\/\s*$/, '')
        .trim();
      pushBlock('module_doc', '/-!', 'Module Overview', start, i, docText);
      i++;
      continue;
    }

    // Look ahead for leading doc comments (/-- ... -/) or attributes (@[...]) attached to a declaration
    let attachStart = i;
    let docComment: string | undefined;
    if (m.isDocCommentStart || m.isAttribute) {
      let j = i;
      const docParts: string[] = [];
      while (j < metas.length) {
        if (metas[j].isDocCommentStart) {
          const dStart = j;
          while (j < metas.length && metas[j].inBlockCommentAfter) j++;
          docParts.push(
            lines
              .slice(dStart, j + 1)
              .join('\n')
              .replace(/^\/--\s*/, '')
              .replace(/-\/\s*$/, '')
              .trim()
          );
          j++;
          continue;
        }
        if (metas[j].isAttribute) {
          j++;
          continue;
        }
        if (metas[j].trimmed === '' || metas[j].trimmed.startsWith('--')) {
          j++;
          continue;
        }
        break;
      }
      if (j < metas.length && metas[j].declKeyword) {
        docComment = docParts.length ? docParts.join('\n\n') : undefined;
        attachStart = i;
        i = j;
      }
    }

    // Top-level declaration
    if (metas[i].declKeyword) {
      const declKw = metas[i].declKeyword!;
      const declName = metas[i].declName || declKw;
      const start = attachStart;
      let end = i;
      let j = i + 1;
      while (j < metas.length) {
        const next = metas[j];
        if (!next.inBlockCommentBefore && next.indent === 0 && next.trimmed.length > 0) {
          if (
            next.declKeyword ||
            next.isSetupLine ||
            next.isDocCommentStart ||
            next.isModuleDocStart ||
            next.isAttribute ||
            next.trimmed.startsWith('import ')
          ) {
            break;
          }
          // Non-indented comment followed by a new top-level decl/setup starts the next section
          if (next.trimmed.startsWith('--') || next.trimmed.startsWith('/-')) {
            let k = j + 1;
            while (k < metas.length && (metas[k].trimmed === '' || metas[k].inBlockCommentBefore || metas[k].trimmed.startsWith('--'))) {
              k++;
            }
            if (
              k < metas.length &&
              metas[k].indent === 0 &&
              (metas[k].declKeyword || metas[k].isSetupLine || metas[k].isDocCommentStart || metas[k].isAttribute)
            ) {
              break;
            }
          }
        }
        end = j;
        j++;
      }
      pushBlock(mapKeywordToKind(declKw), declKw, declName, start, end, docComment);
      i = j;
      continue;
    }

    // Group consecutive setup statements (namespace, open, variable, universe, set_option, notation, etc.)
    if (!metas[i].inBlockCommentBefore && metas[i].isSetupLine) {
      const start = i;
      let end = i;
      let j = i + 1;
      while (j < metas.length) {
        const next = metas[j];
        if (next.trimmed === '') {
          // check if next non-empty line is also setup
          let k = j + 1;
          while (k < metas.length && metas[k].trimmed === '') k++;
          if (k < metas.length && !metas[k].inBlockCommentBefore && metas[k].isSetupLine) {
            j++;
            continue;
          }
          break;
        }
        if (!next.inBlockCommentBefore && next.isSetupLine) {
          end = j;
          j++;
          continue;
        }
        if (next.indent > 0) {
          end = j;
          j++;
          continue;
        }
        break;
      }
      const firstKw = extractSetupKeyword(metas[start].trimmed) || 'setup';
      const label =
        firstKw === 'namespace'
          ? metas[start].trimmed
          : firstKw === 'section'
            ? metas[start].trimmed
            : 'Context & Setup';
      pushBlock('setup', firstKw, label, start, end);
      i = j;
      continue;
    }

    // Fallback: advance over standalone comment or miscellaneous line
    const start = i;
    let end = i;
    if (metas[i].inBlockCommentAfter) {
      while (end < metas.length && metas[end].inBlockCommentAfter) {
        end++;
      }
    }
    if (!metas[start].trimmed.startsWith('--') && !metas[start].trimmed.startsWith('/-')) {
      pushBlock('other', 'code', `Lines ${start + 1}–${end + 1}`, start, end);
    }
    i = end + 1;
  }

  return blocks;
}

/**
 * Lightweight, accurate Lean 4 syntax tokenizer for the left code pane.
 * Tracks multi-line block comment state across lines.
 */
export function tokenizeLeanDocument(source: string): CodeToken[][] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const result: CodeToken[][] = [];
  let commentDepth = 0;
  let isDocBlock = false;

  for (const line of lines) {
    const tokens: CodeToken[] = [];
    let i = 0;

    while (i < line.length) {
      if (commentDepth > 0) {
        const start = i;
        while (i < line.length && commentDepth > 0) {
          if (line[i] === '/' && line[i + 1] === '-') {
            commentDepth++;
            i += 2;
          } else if (line[i] === '-' && line[i + 1] === '/') {
            commentDepth--;
            i += 2;
          } else {
            i++;
          }
        }
        tokens.push({
          kind: isDocBlock ? 'doc' : 'comment',
          text: line.slice(start, i),
        });
        if (commentDepth === 0) isDocBlock = false;
        continue;
      }

      const ch = line[i];
      const next = line[i + 1];

      // Block comment start
      if (ch === '/' && next === '-') {
        isDocBlock = line[i + 2] === '-' || line[i + 2] === '!';
        const start = i;
        commentDepth = 1;
        i += 2;
        while (i < line.length && commentDepth > 0) {
          if (line[i] === '/' && line[i + 1] === '-') {
            commentDepth++;
            i += 2;
          } else if (line[i] === '-' && line[i + 1] === '/') {
            commentDepth--;
            i += 2;
          } else {
            i++;
          }
        }
        tokens.push({
          kind: isDocBlock ? 'doc' : 'comment',
          text: line.slice(start, i),
        });
        if (commentDepth === 0) isDocBlock = false;
        continue;
      }

      // Line comment
      if (ch === '-' && next === '-') {
        tokens.push({ kind: 'comment', text: line.slice(i) });
        break;
      }

      // Attribute @[...]
      if (ch === '@' && next === '[') {
        const close = line.indexOf(']', i + 2);
        if (close !== -1) {
          tokens.push({ kind: 'attribute', text: line.slice(i, close + 1) });
          i = close + 1;
          continue;
        }
      }

      // String literal
      if (ch === '"') {
        const start = i;
        i++;
        while (i < line.length) {
          if (line[i] === '\\' && i + 1 < line.length) {
            i += 2;
          } else if (line[i] === '"') {
            i++;
            break;
          } else {
            i++;
          }
        }
        tokens.push({ kind: 'string', text: line.slice(start, i) });
        continue;
      }

      // Number
      if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_']/.test(line[i - 1]))) {
        const start = i;
        while (i < line.length && /[0-9._]/.test(line[i])) i++;
        tokens.push({ kind: 'number', text: line.slice(start, i) });
        continue;
      }

      // Mathematical Unicode symbols
      if (/[∀∃→←↔⊢≤≥≠∈∉⊆⊂∪∩×·∘¬∧∨⟨⟩∑∏∫∞λ]/.test(ch)) {
        tokens.push({ kind: 'symbol', text: ch });
        i++;
        continue;
      }

      // Identifiers / keywords
      if (/[A-Za-z_ℕℤℚℝℂα-ωΑ-Ω]/.test(ch)) {
        const start = i;
        while (i < line.length && /[A-Za-z0-9_'ℕℤℚℝℂα-ωΑ-Ω]/.test(line[i])) i++;
        const word = line.slice(start, i);
        let kind: TokenKind = 'plain';
        if (LEAN_KEYWORDS.has(word)) {
          kind = 'keyword';
        } else if (LEAN_TACTICS.has(word)) {
          kind = 'tactic';
        } else if (LEAN_TYPES.has(word)) {
          kind = 'type';
        }
        tokens.push({ kind, text: word });
        continue;
      }

      // Plain character run
      const start = i;
      i++;
      while (
        i < line.length &&
        !/[A-Za-z0-9_'"/@\-ℕℤℚℝℂα-ωΑ-Ω∀∃→←↔⊢≤≥≠∈∉⊆⊂∪∩×·∘¬∧∨⟨⟩∑∏∫∞λ]/.test(line[i])
      ) {
        i++;
      }
      tokens.push({ kind: 'plain', text: line.slice(start, i) });
    }

    result.push(tokens);
  }

  return result;
}
