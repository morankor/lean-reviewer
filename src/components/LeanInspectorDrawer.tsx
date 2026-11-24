import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookMarked,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  Info,
  Loader2,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  LeanDiagnostic,
  LeanVerifyResult,
  LineExplanation,
  LineRange,
  SemanticAuditReport,
} from '../types';
import {
  extractLineSyntaxEntries,
  getAllGlossaryEntries,
  LeanGlossaryEntry,
  lookupGlossary,
} from '../lib/leanGlossary';
import { StaticAuditSummary } from '../lib/leanVerify';
import { renderMarkdownWithMath } from '../lib/markdownMath';

export type InspectorTab = 'learn' | 'verify';

interface LeanInspectorDrawerProps {
  open: boolean;
  activeTab: InspectorTab;
  selectedLine: number | null;
  selectedLineText: string;
  selectedToken: string | null;
  staticAudit: StaticAuditSummary;
  verifyResult: LeanVerifyResult | null;
  isVerifying: boolean;
  semanticAudit: SemanticAuditReport | null;
  isAuditing: boolean;
  auditError: string | null;
  lineExplanation: LineExplanation | null;
  isExplainingLine: boolean;
  explainError: string | null;
  onToggleOpen: () => void;
  onChangeTab: (tab: InspectorTab) => void;
  onExplainLine: (lineNumber: number, question?: string) => void;
  onRunVerify: () => void;
  onRunSemanticAudit: () => void;
  onJumpToRange: (range: LineRange) => void;
  onOpenSettings: () => void;
}

const InlineMath: React.FC<{ content: string; className?: string }> = ({ content, className }) => {
  const html = useMemo(() => renderMarkdownWithMath(content), [content]);
  return <div className={`inspector-prose ${className ?? ''}`} dangerouslySetInnerHTML={{ __html: html }} />;
};

export const LeanInspectorDrawer: React.FC<LeanInspectorDrawerProps> = ({
  open,
  activeTab,
  selectedLine,
  selectedLineText,
  selectedToken,
  staticAudit,
  verifyResult,
  isVerifying,
  semanticAudit,
  isAuditing,
  auditError,
  lineExplanation,
  isExplainingLine,
  explainError,
  onToggleOpen,
  onChangeTab,
  onExplainLine,
  onRunVerify,
  onRunSemanticAudit,
  onJumpToRange,
  onOpenSettings,
}) => {
  const [selectedChipKey, setSelectedChipKey] = useState<string | null>(null);
  const [glossaryQuery, setGlossaryQuery] = useState('');
  const [questionInput, setQuestionInput] = useState('');

  // Reset manual chip override whenever the user clicks a new line or token in the code pane
  useEffect(() => {
    setSelectedChipKey(null);
  }, [selectedLine, selectedToken]);

  const lineEntries = useMemo(
    () => (selectedLineText ? extractLineSyntaxEntries(selectedLineText) : []),
    [selectedLineText]
  );

  // Determine which glossary entry is displayed
  const activeGlossaryEntry: LeanGlossaryEntry | undefined = useMemo(() => {
    if (glossaryQuery.trim()) {
      const q = glossaryQuery.trim().toLowerCase();
      return getAllGlossaryEntries().find(
        (e) =>
          e.key.toLowerCase() === q ||
          e.title.toLowerCase().includes(q) ||
          e.summary.toLowerCase().includes(q)
      );
    }
    if (selectedChipKey) {
      const exact = lookupGlossary(selectedChipKey);
      if (exact) return exact;
    }
    if (selectedToken) {
      const tokEntry = lookupGlossary(selectedToken);
      if (tokEntry) return tokEntry;
    }
    return lineEntries[0];
  }, [glossaryQuery, selectedChipKey, selectedToken, lineEntries]);

  const filteredGlossary = useMemo(() => {
    const q = glossaryQuery.trim().toLowerCase();
    if (!q) return [];
    return getAllGlossaryEntries()
      .filter(
        (e) =>
          e.key.toLowerCase().includes(q) ||
          e.title.toLowerCase().includes(q) ||
          e.summary.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [glossaryQuery]);

  const allDiagnostics: LeanDiagnostic[] = useMemo(() => {
    const list = [...(verifyResult?.diagnostics ?? []), ...staticAudit.diagnostics];
    return list.sort((a, b) => a.line - b.line || a.column - b.column);
  }, [verifyResult, staticAudit]);

  const errorCount = allDiagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = allDiagnostics.filter((d) => d.severity === 'warning').length;

  const handleAskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLine) return;
    const q = questionInput.trim();
    onExplainLine(selectedLine, q || undefined);
    setQuestionInput('');
  };

  return (
    <div className={`inspector-drawer ${open ? 'open' : 'collapsed'}`}>
      <div className="inspector-bar">
        <div className="inspector-tabs">
          <button
            type="button"
            className={`inspector-tab ${activeTab === 'learn' && open ? 'active' : ''}`}
            onClick={() => {
              onChangeTab('learn');
              if (!open) onToggleOpen();
            }}
          >
            <GraduationCap size={14} />
            <span>Learn Syntax</span>
            {selectedLine && <span className="tab-pill">L{selectedLine}</span>}
          </button>

          <button
            type="button"
            className={`inspector-tab ${activeTab === 'verify' && open ? 'active' : ''}`}
            onClick={() => {
              onChangeTab('verify');
              if (!open) onToggleOpen();
            }}
          >
            <ShieldCheck size={14} />
            <span>Verify &amp; Audit</span>
            {errorCount > 0 ? (
              <span className="tab-pill err">{errorCount} err</span>
            ) : warningCount > 0 ? (
              <span className="tab-pill warn">{warningCount} warn</span>
            ) : verifyResult?.ranCompiler && verifyResult.exitCode === 0 ? (
              <span className="tab-pill ok">Verified</span>
            ) : null}
          </button>
        </div>

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleOpen}
          title={open ? 'Collapse inspector drawer' : 'Expand inspector drawer'}
        >
          {open ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
        </button>
      </div>

      {open && (
        <div className="inspector-body">
          {activeTab === 'learn' ? (
            <div className="learn-panel">
              {/* Line preview + quick AI actions */}
              <div className="learn-top-row">
                {selectedLine ? (
                  <div className="selected-line-bar">
                    <span className="line-pill">L{selectedLine}</span>
                    <code className="selected-line-code" title={selectedLineText}>
                      {selectedLineText.trim() || '(blank line)'}
                    </code>
                    <button
                      type="button"
                      className="primary-btn compact"
                      disabled={isExplainingLine}
                      onClick={() => onExplainLine(selectedLine)}
                      title="Ask AI to break down this line's Lean 4 syntax and proof state"
                    >
                      {isExplainingLine ? (
                        <Loader2 size={12} className="spin" />
                      ) : (
                        <Sparkles size={12} />
                      )}
                      <span>Explain Line</span>
                    </button>
                  </div>
                ) : (
                  <div className="inspector-hint">
                    <BookMarked size={14} />
                    <span>
                      Click any line or token in the Lean 4 code above to inspect its syntax,
                      tactics, and proof state.
                    </span>
                  </div>
                )}

                <div className="glossary-search-wrap">
                  <Search size={12} className="glossary-search-icon" />
                  <input
                    type="text"
                    className="glossary-search"
                    value={glossaryQuery}
                    onChange={(e) => setGlossaryQuery(e.target.value)}
                    placeholder="Look up Lean syntax (e.g. obtain, refine, ∀, {…})…"
                  />
                </div>
              </div>

              {/* Search chips or current line's detected syntax constructs */}
              {(filteredGlossary.length > 0 || lineEntries.length > 0) && (
                <div className="syntax-chip-strip">
                  <span className="strip-label">
                    {glossaryQuery.trim() ? 'Matches:' : 'On this line:'}
                  </span>
                  {(glossaryQuery.trim() ? filteredGlossary : lineEntries).map((entry) => {
                    const isActive = activeGlossaryEntry?.key === entry.key;
                    return (
                      <button
                        key={entry.key}
                        type="button"
                        className={`syntax-chip cat-${entry.category} ${isActive ? 'active' : ''}`}
                        onClick={() => {
                          setGlossaryQuery('');
                          setSelectedChipKey(entry.key);
                        }}
                      >
                        {entry.key}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Offline instant syntax card */}
              {activeGlossaryEntry && (
                <div className="glossary-card">
                  <div className="glossary-card-head">
                    <span className={`cat-badge cat-${activeGlossaryEntry.category}`}>
                      {activeGlossaryEntry.category}
                    </span>
                    <strong className="glossary-title">{activeGlossaryEntry.title}</strong>
                  </div>
                  <InlineMath content={activeGlossaryEntry.summary} className="glossary-summary" />
                  <div className="glossary-meta-grid">
                    <div>
                      <span className="meta-label">Syntax</span>
                      <pre className="mini-code">{activeGlossaryEntry.syntaxPattern}</pre>
                    </div>
                    <div>
                      <span className="meta-label">Example</span>
                      <pre className="mini-code">{activeGlossaryEntry.example}</pre>
                    </div>
                  </div>
                  {activeGlossaryEntry.goalEffect && (
                    <div className="goal-effect-line">
                      <strong>Proof state effect:</strong>{' '}
                      <InlineMath content={activeGlossaryEntry.goalEffect} />
                    </div>
                  )}
                </div>
              )}

              {/* Ask a question about the selected line */}
              {selectedLine && (
                <form className="ask-line-form" onSubmit={handleAskSubmit}>
                  <input
                    type="text"
                    className="ask-line-input"
                    value={questionInput}
                    onChange={(e) => setQuestionInput(e.target.value)}
                    placeholder={`Ask anything about line ${selectedLine} (e.g., "Why curly braces here?", "What is the goal state?")`}
                  />
                  <button
                    type="submit"
                    className="pill-btn"
                    disabled={isExplainingLine}
                  >
                    <Send size={12} />
                    <span>Ask AI</span>
                  </button>
                </form>
              )}

              {/* AI Line Explanation output */}
              {explainError && (
                <div className="inline-alert error">
                  <AlertCircle size={14} />
                  <span>{explainError}</span>
                  {explainError.toLowerCase().includes('settings') && (
                    <button type="button" className="banner-link" onClick={onOpenSettings}>
                      Settings
                    </button>
                  )}
                </div>
              )}

              {lineExplanation && (
                <div className="ai-explain-card">
                  <div className="ai-explain-head">
                    <Sparkles size={13} />
                    <strong>
                      Line {lineExplanation.lineNumber} Breakdown
                      {lineExplanation.question ? ` — "${lineExplanation.question}"` : ''}
                    </strong>
                  </div>
                  <InlineMath content={lineExplanation.summary} />

                  {lineExplanation.syntaxBreakdown.length > 0 && (
                    <ul className="syntax-breakdown-list">
                      {lineExplanation.syntaxBreakdown.map((item, idx) => (
                        <li key={idx}>
                          <code className="breakdown-snip">{item.snippet}</code>
                          <InlineMath content={item.meaning} />
                        </li>
                      ))}
                    </ul>
                  )}

                  {(lineExplanation.goalBefore || lineExplanation.goalAfter) && (
                    <div className="goal-diff-grid">
                      {lineExplanation.goalBefore && (
                        <div className="goal-box">
                          <span className="meta-label">Proof State Before</span>
                          <pre className="mini-code">{lineExplanation.goalBefore}</pre>
                        </div>
                      )}
                      {lineExplanation.goalAfter && (
                        <div className="goal-box">
                          <span className="meta-label">Proof State After</span>
                          <pre className="mini-code">{lineExplanation.goalAfter}</pre>
                        </div>
                      )}
                    </div>
                  )}

                  {lineExplanation.tip && (
                    <div className="learn-tip">
                      <strong>Tip:</strong> <InlineMath content={lineExplanation.tip} />
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="verify-panel">
              <div className="verify-toolbar">
                <div className="verify-actions">
                  <button
                    type="button"
                    className="primary-btn compact"
                    onClick={onRunVerify}
                    disabled={isVerifying}
                    title="Typecheck with your local Lean 4 compiler (lean / lake env lean)"
                  >
                    {isVerifying ? <Loader2 size={13} className="spin" /> : <ShieldCheck size={13} />}
                    <span>{isVerifying ? 'Checking with Lean…' : 'Verify with Lean 4'}</span>
                  </button>

                  <button
                    type="button"
                    className="pill-btn"
                    onClick={onRunSemanticAudit}
                    disabled={isAuditing}
                    title="Use AI to audit whether Lean statements faithfully match the claimed mathematics"
                  >
                    {isAuditing ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
                    <span>{isAuditing ? 'Auditing…' : 'AI Soundness Audit'}</span>
                  </button>
                </div>

                <div className="static-pills">
                  <span className={`stat-pill ${staticAudit.sorryCount > 0 ? 'warn' : 'ok'}`}>
                    {staticAudit.sorryCount} sorry
                  </span>
                  <span className={`stat-pill ${staticAudit.axiomCount > 0 ? 'warn' : 'ok'}`}>
                    {staticAudit.axiomCount} axioms
                  </span>
                  {verifyResult?.leanVersion && (
                    <span className="stat-pill neutral" title={verifyResult.projectRoot || 'Standalone Lean 4'}>
                      {verifyResult.leanVersion.split(',')[0]}
                    </span>
                  )}
                </div>
              </div>

              {/* Compiler Result Banner */}
              {verifyResult && (
                <div
                  className={`verify-banner ${
                    !verifyResult.ranCompiler
                      ? 'info'
                      : verifyResult.exitCode === 0 && errorCount === 0
                        ? 'ok'
                        : 'error'
                  }`}
                >
                  {!verifyResult.ranCompiler ? (
                    <Info size={14} />
                  ) : verifyResult.exitCode === 0 && errorCount === 0 ? (
                    <CheckCircle2 size={14} />
                  ) : (
                    <AlertCircle size={14} />
                  )}
                  <div className="verify-banner-text">
                    {!verifyResult.ranCompiler ? (
                      verifyResult.compilerMessage
                    ) : verifyResult.exitCode === 0 && errorCount === 0 ? (
                      <>
                        <strong>Verified by Lean 4 kernel</strong>
                        {verifyResult.durationMs ? ` in ${(verifyResult.durationMs / 1000).toFixed(2)}s` : ''}
                        {verifyResult.projectRoot ? ` (via lake env)` : ' (standalone)'}
                        {staticAudit.sorryCount > 0
                          ? ` — contains ${staticAudit.sorryCount} unfinished \`sorry\`.`
                          : ' — zero kernel errors.'}
                      </>
                    ) : (
                      <>
                        <strong>Lean reported issues</strong>
                        {verifyResult.compilerMessage ? `: ${verifyResult.compilerMessage}` : ''}
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Diagnostics List */}
              {allDiagnostics.length > 0 ? (
                <div className="diag-list">
                  {allDiagnostics.map((d, idx) => (
                    <div
                      key={`${d.source}-${d.line}-${d.column}-${idx}`}
                      className={`diag-item sev-${d.severity}`}
                      onClick={() =>
                        onJumpToRange({ startLine: d.line, endLine: d.line, source: 'prose' })
                      }
                    >
                      <div className="diag-head">
                        <span className="diag-sev-icon">
                          {d.severity === 'error' ? (
                            <AlertCircle size={13} />
                          ) : d.severity === 'warning' ? (
                            <AlertTriangle size={13} />
                          ) : (
                            <Info size={13} />
                          )}
                        </span>
                        <span className="line-pill">
                          L{d.line}:{d.column}
                        </span>
                        <span className="diag-source">
                          {d.source === 'lean' ? 'Lean 4 Kernel' : 'Static Audit'}
                        </span>
                        {d.severity === 'error' && (
                          <button
                            type="button"
                            className="link-btn diag-explain-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              onChangeTab('learn');
                              onJumpToRange({ startLine: d.line, endLine: d.line, source: 'prose' });
                              onExplainLine(
                                d.line,
                                `Explain this Lean 4 compiler error and how to fix it: ${d.message}`
                              );
                            }}
                          >
                            Explain Error
                          </button>
                        )}
                      </div>
                      <pre className="diag-message">{d.message}</pre>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="inspector-hint">
                  <CheckCircle2 size={14} />
                  <span>
                    No static issues detected. Click <strong>Verify with Lean 4</strong> to run the
                    real Lean kernel, or <strong>AI Soundness Audit</strong> to verify mathematical
                    faithfulness.
                  </span>
                </div>
              )}

              {/* AI Semantic Audit Report */}
              {auditError && (
                <div className="inline-alert error">
                  <AlertCircle size={14} />
                  <span>{auditError}</span>
                  {auditError.toLowerCase().includes('settings') && (
                    <button type="button" className="banner-link" onClick={onOpenSettings}>
                      Settings
                    </button>
                  )}
                </div>
              )}

              {semanticAudit && (
                <div className="audit-report">
                  <div className="audit-report-head">
                    <Sparkles size={13} />
                    <strong>AI Formalization Audit</strong>
                    <span className={`verdict-pill verdict-${semanticAudit.overallVerdict}`}>
                      {semanticAudit.overallVerdict === 'sound'
                        ? 'Sound'
                        : semanticAudit.overallVerdict === 'warnings'
                          ? 'Warnings'
                          : 'Issues Found'}
                    </span>
                  </div>
                  <InlineMath content={semanticAudit.summary} className="audit-summary" />
                  <div className="audit-items">
                    {semanticAudit.items.map((item) => (
                      <div
                        key={item.id}
                        className={`audit-item audit-${item.severity}`}
                        onClick={() =>
                          onJumpToRange({
                            startLine: item.startLine,
                            endLine: item.endLine,
                            source: 'prose',
                          })
                        }
                      >
                        <div className="audit-item-head">
                          <span className={`audit-badge badge-${item.severity}`}>
                            {item.severity}
                          </span>
                          <strong>{item.title}</strong>
                          <span className="line-pill">
                            L{item.startLine}
                            {item.endLine > item.startLine ? `–L${item.endLine}` : ''}
                          </span>
                        </div>
                        <InlineMath content={item.explanationMarkdown} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
