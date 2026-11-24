import React, { useEffect, useMemo, useRef } from 'react';
import {
  Code2,
  Edit3,
  Eye,
  GraduationCap,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  LeanBlock,
  LeanDiagnostic,
  LeanVerifyResult,
  LineExplanation,
  LineRange,
  SemanticAuditReport,
} from '../types';
import { tokenizeLeanDocument } from '../lib/leanParser';
import { StaticAuditSummary } from '../lib/leanVerify';
import { InspectorTab, LeanInspectorDrawer } from './LeanInspectorDrawer';

interface LeanCodePaneProps {
  fileName: string;
  filePath?: string;
  code: string;
  blocks: LeanBlock[];
  fontSize: number;
  isEditing: boolean;
  activeRange: LineRange | null;
  hoverRange: LineRange | null;
  selectedLine: number | null;
  selectedToken: string | null;
  inspectorOpen: boolean;
  inspectorTab: InspectorTab;
  staticAudit: StaticAuditSummary;
  verifyResult: LeanVerifyResult | null;
  isVerifying: boolean;
  semanticAudit: SemanticAuditReport | null;
  isAuditing: boolean;
  auditError: string | null;
  lineExplanation: LineExplanation | null;
  isExplainingLine: boolean;
  explainError: string | null;
  onToggleEdit: () => void;
  onChangeCode: (newCode: string) => void;
  onSelectLine: (lineNumber: number, tokenText?: string) => void;
  onHoverLine: (lineNumber: number | null) => void;
  onReloadFromDisk?: () => void;
  onToggleInspector: () => void;
  onChangeInspectorTab: (tab: InspectorTab) => void;
  onExplainLine: (lineNumber: number, question?: string) => void;
  onRunVerify: () => void;
  onRunSemanticAudit: () => void;
  onJumpToRange: (range: LineRange) => void;
  onOpenSettings: () => void;
}

export const LeanCodePane: React.FC<LeanCodePaneProps> = ({
  fileName,
  filePath,
  code,
  blocks,
  fontSize,
  isEditing,
  activeRange,
  hoverRange,
  selectedLine,
  selectedToken,
  inspectorOpen,
  inspectorTab,
  staticAudit,
  verifyResult,
  isVerifying,
  semanticAudit,
  isAuditing,
  auditError,
  lineExplanation,
  isExplainingLine,
  explainError,
  onToggleEdit,
  onChangeCode,
  onSelectLine,
  onHoverLine,
  onReloadFromDisk,
  onToggleInspector,
  onChangeInspectorTab,
  onExplainLine,
  onRunVerify,
  onRunSemanticAudit,
  onJumpToRange,
  onOpenSettings,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const rawLines = useMemo(() => code.replace(/\r\n/g, '\n').split('\n'), [code]);
  const tokenizedLines = useMemo(() => tokenizeLeanDocument(code), [code]);

  const blockStartMap = useMemo(() => {
    const map = new Map<number, LeanBlock>();
    for (const b of blocks) {
      map.set(b.startLine, b);
    }
    return map;
  }, [blocks]);

  const diagByLine = useMemo(() => {
    const map = new Map<number, LeanDiagnostic[]>();
    const all = [...(verifyResult?.diagnostics ?? []), ...staticAudit.diagnostics];
    for (const d of all) {
      const existing = map.get(d.line) ?? [];
      existing.push(d);
      map.set(d.line, existing);
    }
    return map;
  }, [verifyResult, staticAudit]);

  const errorCount = (verifyResult?.diagnostics ?? []).filter((d) => d.severity === 'error').length;
  const verifyStatusClass =
    errorCount > 0
      ? 'verify-err'
      : verifyResult?.ranCompiler && verifyResult.exitCode === 0
        ? 'verify-ok'
        : staticAudit.sorryCount > 0
          ? 'verify-warn'
          : '';

  // Smoothly scroll to highlighted range when triggered from the prose pane or diagnostics
  useEffect(() => {
    if (!activeRange || activeRange.source !== 'prose' || isEditing) return;
    const el = lineRefs.current.get(activeRange.startLine);
    if (el && scrollContainerRef.current) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeRange, isEditing]);

  const selectedLineText =
    selectedLine !== null && selectedLine >= 1 && selectedLine <= rawLines.length
      ? rawLines[selectedLine - 1]
      : '';

  return (
    <section className="pane code-pane" aria-label="Lean 4 Source Code">
      <div className="pane-header">
        <div className="pane-header-left">
          <Code2 size={15} className="pane-icon" />
          <span className="pane-title" title={filePath || fileName}>
            {fileName}
          </span>
          <span className="pane-meta">{tokenizedLines.length} lines</span>
        </div>
        <div className="pane-header-actions">
          {filePath && onReloadFromDisk && (
            <button
              type="button"
              className="icon-btn"
              onClick={onReloadFromDisk}
              title="Reload file from disk"
            >
              <RefreshCw size={13} />
            </button>
          )}
          <button
            type="button"
            className={`pill-btn ${verifyStatusClass}`}
            onClick={() => {
              onChangeInspectorTab('verify');
              if (!inspectorOpen) onToggleInspector();
              onRunVerify();
            }}
            disabled={isVerifying}
            title="Verify this Lean 4 code with your local Lean 4 kernel"
          >
            {isVerifying ? <Loader2 size={13} className="spin" /> : <ShieldCheck size={13} />}
            <span>
              {isVerifying
                ? 'Verifying…'
                : errorCount > 0
                  ? `Verify (${errorCount} err)`
                  : verifyResult?.ranCompiler && verifyResult.exitCode === 0
                    ? 'Verified ✓'
                    : 'Verify'}
            </span>
          </button>
          <button
            type="button"
            className={`pill-btn ${inspectorOpen && inspectorTab === 'learn' ? 'active' : ''}`}
            onClick={() => {
              if (inspectorOpen && inspectorTab === 'learn') {
                onToggleInspector();
              } else {
                onChangeInspectorTab('learn');
                if (!inspectorOpen) onToggleInspector();
              }
            }}
            title="Toggle interactive Lean 4 Syntax & Tactic Inspector"
          >
            <GraduationCap size={13} />
            <span>Syntax</span>
          </button>
          <button
            type="button"
            className={`pill-btn ${isEditing ? 'active' : ''}`}
            onClick={onToggleEdit}
            title={isEditing ? 'Switch back to synchronized Review view' : 'Edit or paste Lean 4 code'}
          >
            {isEditing ? <Eye size={13} /> : <Edit3 size={13} />}
            <span>{isEditing ? 'Review' : 'Edit'}</span>
          </button>
        </div>
      </div>

      {isEditing ? (
        <div className="code-editor-wrap">
          <textarea
            className="code-textarea"
            style={{ fontSize: `${fontSize}px` }}
            value={code}
            onChange={(e) => onChangeCode(e.target.value)}
            spellCheck={false}
            placeholder="-- Paste Lean 4 code here..."
          />
        </div>
      ) : (
        <div
          className="code-scroll"
          ref={scrollContainerRef}
          onMouseLeave={() => onHoverLine(null)}
        >
          <div className="code-lines" style={{ fontSize: `${fontSize}px` }}>
            {tokenizedLines.map((tokens, idx) => {
              const lineNum = idx + 1;
              const isSelected =
                activeRange !== null &&
                lineNum >= activeRange.startLine &&
                lineNum <= activeRange.endLine;
              const isFocusLine = selectedLine === lineNum;
              const isHovered =
                !isSelected &&
                hoverRange !== null &&
                lineNum >= hoverRange.startLine &&
                lineNum <= hoverRange.endLine;
              const blockStart = blockStartMap.get(lineNum);
              const lineDiags = diagByLine.get(lineNum);
              const worstDiag = lineDiags?.some((d) => d.severity === 'error')
                ? 'error'
                : lineDiags?.some((d) => d.severity === 'warning')
                  ? 'warning'
                  : lineDiags?.length
                    ? 'info'
                    : null;

              return (
                <div
                  key={lineNum}
                  ref={(el) => {
                    if (el) lineRefs.current.set(lineNum, el);
                    else lineRefs.current.delete(lineNum);
                  }}
                  className={`code-line ${isSelected ? 'selected' : ''} ${
                    isFocusLine ? 'focus-line' : ''
                  } ${isHovered ? 'hovered' : ''} ${
                    worstDiag ? `diag-line-${worstDiag}` : ''
                  } ${blockStart ? `block-start block-${blockStart.kind}` : ''}`}
                  onClick={() => onSelectLine(lineNum)}
                  onMouseEnter={() => onHoverLine(lineNum)}
                >
                  <span
                    className="line-gutter"
                    title={lineDiags ? lineDiags.map((d) => d.message).join('\n') : undefined}
                  >
                    {worstDiag && <span className={`diag-dot dot-${worstDiag}`} />}
                    <span className="line-num">{lineNum}</span>
                  </span>
                  <span className="line-content">
                    {tokens.length === 0 ? (
                      '\u00A0'
                    ) : (
                      tokens.map((tok, tIdx) => (
                        <span
                          key={tIdx}
                          className={`tok-${tok.kind} ${
                            tok.kind !== 'plain' && tok.kind !== 'comment' && tok.kind !== 'doc'
                              ? 'tok-inspectable'
                              : ''
                          }`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectLine(lineNum, tok.text);
                          }}
                        >
                          {tok.text}
                        </span>
                      ))
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <LeanInspectorDrawer
        open={inspectorOpen}
        activeTab={inspectorTab}
        selectedLine={selectedLine}
        selectedLineText={selectedLineText}
        selectedToken={selectedToken}
        staticAudit={staticAudit}
        verifyResult={verifyResult}
        isVerifying={isVerifying}
        semanticAudit={semanticAudit}
        isAuditing={isAuditing}
        auditError={auditError}
        lineExplanation={lineExplanation}
        isExplainingLine={isExplainingLine}
        explainError={explainError}
        onToggleOpen={onToggleInspector}
        onChangeTab={onChangeInspectorTab}
        onExplainLine={onExplainLine}
        onRunVerify={onRunVerify}
        onRunSemanticAudit={onRunSemanticAudit}
        onJumpToRange={onJumpToRange}
        onOpenSettings={onOpenSettings}
      />
    </section>
  );
};
