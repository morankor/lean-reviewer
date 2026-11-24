export type ProviderId =
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'ollama'
  | 'claude_cli'
  | 'codex_cli'
  | 'gemini_cli';

export type SubscriptionCliProviderId = 'claude_cli' | 'codex_cli' | 'gemini_cli';

export interface CliStatusInfo {
  id: SubscriptionCliProviderId;
  binary: string;
  installed: boolean;
  path?: string;
  version?: string;
}

export type DetailLevel = 'overview' | 'standard' | 'detailed';

export type ThemeMode = 'system' | 'light' | 'dark';

export type LeanBlockKind =
  | 'imports'
  | 'module_doc'
  | 'setup'
  | 'definition'
  | 'structure'
  | 'inductive'
  | 'class'
  | 'theorem'
  | 'lemma'
  | 'example'
  | 'instance'
  | 'axiom'
  | 'other';

export interface LeanBlock {
  id: string;
  kind: LeanBlockKind;
  keyword: string;
  name: string;
  startLine: number; // 1-indexed inclusive
  endLine: number; // 1-indexed inclusive
  code: string;
  docComment?: string;
  signature: string;
  hasProof: boolean;
}

export interface ProofStep {
  id: string;
  startLine: number;
  endLine: number;
  label: string;
  explanationMarkdown: string;
}

export type ReviewSectionKind =
  | 'setup'
  | 'definition'
  | 'structure'
  | 'inductive'
  | 'theorem'
  | 'lemma'
  | 'example'
  | 'axiom'
  | 'remark';

export interface ReviewSection {
  id: string;
  kind: ReviewSectionKind;
  name: string;
  displayTitle: string;
  startLine: number;
  endLine: number;
  statementMarkdown: string;
  intuition?: string;
  proofSteps: ProofStep[];
}

export interface ReviewDocument {
  title: string;
  summary: string;
  detailLevel: DetailLevel;
  provider?: ProviderId | 'outline' | 'sample';
  model?: string;
  generatedAt: string;
  sections: ReviewSection[];
}

export interface FileTreeNode {
  name: string;
  path: string;
  isDirectory: boolean;
  children?: FileTreeNode[];
}

export interface OpenDocument {
  id: string;
  name: string;
  path?: string; // undefined for scratchpad or sample
  content: string;
  isSample?: boolean;
  isScratchpad?: boolean;
  modifiedAt?: number;
}

export interface ProviderConfig {
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export interface AppSettings {
  provider: ProviderId;
  providers: Record<ProviderId, ProviderConfig>;
  detailLevel: DetailLevel;
  theme: ThemeMode;
  fontSize: number;
  autoTranslateOnOpen: boolean;
  recentFiles: { name: string; path: string }[];
}

export interface LineRange {
  startLine: number;
  endLine: number;
  sectionId?: string;
  stepId?: string;
  source?: 'code' | 'prose';
}

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export interface LeanDiagnostic {
  line: number;
  column: number;
  severity: DiagnosticSeverity;
  message: string;
  source: 'lean' | 'static';
}

export interface LeanVerifyResult {
  ranCompiler: boolean;
  leanVersion?: string;
  projectRoot?: string;
  exitCode?: number;
  durationMs?: number;
  compilerMessage?: string;
  diagnostics: LeanDiagnostic[];
}

export interface SemanticAuditItem {
  id: string;
  severity: 'pass' | 'warning' | 'issue';
  title: string;
  startLine: number;
  endLine: number;
  explanationMarkdown: string;
}

export interface SemanticAuditReport {
  overallVerdict: 'sound' | 'warnings' | 'issues';
  summary: string;
  items: SemanticAuditItem[];
  generatedAt: string;
  model?: string;
}

export interface LineExplanation {
  lineNumber: number;
  lineCode: string;
  question?: string;
  summary: string;
  syntaxBreakdown: { snippet: string; meaning: string }[];
  goalBefore?: string;
  goalAfter?: string;
  tip?: string;
}

export const DEFAULT_MODELS: Record<ProviderId, string[]> = {
  gemini: [
    'gemini-2.5-flash',
    'gemini-2.5-pro',
    'gemini-2.0-flash',
  ],
  openai: [
    'gpt-4.1',
    'gpt-4.1-mini',
    'gpt-4o',
    'o4-mini',
  ],
  anthropic: [
    'claude-sonnet-4-20250514',
    'claude-3-7-sonnet-latest',
    'claude-3-5-haiku-latest',
  ],
  ollama: [
    'qwen2.5:14b',
    'llama3.1:8b',
    'deepseek-r1:14b',
  ],
  claude_cli: [
    'default',
    'sonnet',
    'opus',
    'haiku',
  ],
  codex_cli: [
    'default',
    'o4-mini',
    'gpt-5',
  ],
  gemini_cli: [
    'default',
    'gemini-2.5-pro',
    'gemini-2.5-flash',
  ],
};

export const DEFAULT_SETTINGS: AppSettings = {
  provider: 'ollama',
  providers: {
    gemini: { apiKey: '', model: 'gemini-2.5-flash' },
    openai: { apiKey: '', model: 'gpt-4.1-mini', baseUrl: 'https://api.openai.com/v1' },
    anthropic: { apiKey: '', model: 'claude-sonnet-4-20250514' },
    ollama: { apiKey: '', model: 'qwen2.5:14b', baseUrl: 'http://localhost:11434' },
    claude_cli: { apiKey: '', model: 'default', baseUrl: '' },
    codex_cli: { apiKey: '', model: 'default', baseUrl: '' },
    gemini_cli: { apiKey: '', model: 'default', baseUrl: '' },
  },
  detailLevel: 'standard',
  theme: 'system',
  fontSize: 13,
  autoTranslateOnOpen: false,
  recentFiles: [],
};
