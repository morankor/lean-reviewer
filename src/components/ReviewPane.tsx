import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  Download,
  Lightbulb,
  Loader2,
  Sparkles,
  Square,
} from 'lucide-react';
import { DetailLevel, LineRange, ReviewDocument, ReviewSection } from '../types';
import { renderMarkdownWithMath } from '../lib/markdownMath';

interface ReviewPaneProps {
  review: ReviewDocument;
  detailLevel: DetailLevel;
  isTranslating: boolean;
  progressText: string | null;
  errorMessage: string | null;
  activeRange: LineRange | null;
  hoverRange: LineRange | null;
  onChangeDetailLevel: (level: DetailLevel) => void;
  onTranslate: (forceRefresh?: boolean) => void;
  onCancelTranslate: () => void;
  onOpenSettings: () => void;
  onSelectRange: (range: LineRange) => void;
  onHoverRange: (range: LineRange | null) => void;
  onExportMarkdown: () => void;
  onExportLatex: () => void;
  onCopyMarkdown: () => void;
}

const KIND_META: Record<
  ReviewSection['kind'],
  { label: string; className: string }
> = {
  theorem: { label: 'Theorem', className: 'badge-theorem' },
  lemma: { label: 'Lemma', className: 'badge-lemma' },
  definition: { label: 'Definition', className: 'badge-definition' },
  structure: { label: 'Structure', className: 'badge-definition' },
  inductive: { label: 'Inductive', className: 'badge-definition' },
  example: { label: 'Example', className: 'badge-example' },
  axiom: { label: 'Axiom', className: 'badge-axiom' },
  setup: { label: 'Setup', className: 'badge-setup' },
  remark: { label: 'Note', className: 'badge-setup' },
};

const MathMarkdown: React.FC<{ content: string; className?: string }> = React.memo(
  ({ content, className }) => {
    const html = useMemo(() => renderMarkdownWithMath(content), [content]);
    return (
      <div
        className={`math-prose ${className ?? ''}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
);

function rangesOverlap(
  aStart: number,
  aEnd: number,
  b: LineRange | null
): boolean {
  if (!b) return false;
  return aStart <= b.endLine && b.startLine <= aEnd;
}

export const ReviewPane: React.FC<ReviewPaneProps> = ({
  review,
  detailLevel,
  isTranslating,
  progressText,
  errorMessage,
  activeRange,
  hoverRange,
  onChangeDetailLevel,
  onTranslate,
  onCancelTranslate,
  onOpenSettings,
  onSelectRange,
  onHoverRange,
  onExportMarkdown,
  onExportLatex,
  onCopyMarkdown,
}) => {
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const sectionRefs = useRef<Map<string, HTMLElement>>(new Map());
  const stepRefs = useRef<Map<string, HTMLLIElement>>(new Map());
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Scroll matching section or proof step into view when clicked from the code pane
  useEffect(() => {
    if (!activeRange || activeRange.source !== 'code') return;

    // Prefer the most specific matching proof step first
    for (const sec of review.sections) {
      for (const step of sec.proofSteps) {
        if (rangesOverlap(step.startLine, step.endLine, activeRange)) {
          const el = stepRefs.current.get(step.id);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
          }
        }
      }
    }
    for (const sec of review.sections) {
      if (rangesOverlap(sec.startLine, sec.endLine, activeRange)) {
        const el = sectionRefs.current.get(sec.id);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
      }
    }
  }, [activeRange, review.sections]);

  const handleCopy = () => {
    onCopyMarkdown();
    setCopied(true);
    setExportMenuOpen(false);
    setTimeout(() => setCopied(false), 1800);
  };

  const isOutlineOnly = review.provider === 'outline';

  return (
    <section className="pane review-pane" aria-label="Human-Readable Review">
      <div className="pane-header">
        <div className="pane-header-left">
          <BookOpen size={15} className="pane-icon" />
          <span className="pane-title">Readable Math</span>
          {review.model && (
            <span className="pane-meta" title={`Generated via ${review.provider}`}>
              {review.model}
            </span>
          )}
        </div>

        <div className="pane-header-actions">
          <div className="segmented" role="group" aria-label="Detail level">
            {(
              [
                { id: 'overview', label: 'Overview' },
                { id: 'standard', label: 'Standard' },
                { id: 'detailed', label: 'Line-by-Line' },
              ] as { id: DetailLevel; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`seg-btn ${detailLevel === opt.id ? 'active' : ''}`}
                onClick={() => onChangeDetailLevel(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {isTranslating ? (
            <button
              type="button"
              className="primary-btn danger"
              onClick={onCancelTranslate}
              title="Cancel translation"
            >
              <Square size={12} />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              className="primary-btn"
              onClick={() => onTranslate(!isOutlineOnly)}
              title="Translate Lean 4 code into human-readable math (⌘R)"
            >
              <Sparkles size={13} />
              <span>{isOutlineOnly ? 'Translate with AI' : 'Re-translate'}</span>
            </button>
          )}

          <div className="dropdown-wrap" ref={menuRef}>
            <button
              type="button"
              className="pill-btn"
              onClick={() => setExportMenuOpen((o) => !o)}
              title="Export Markdown or LaTeX"
            >
              {copied ? <Check size={13} /> : <Download size={13} />}
              <span>{copied ? 'Copied' : 'Export'}</span>
            </button>
            {exportMenuOpen && (
              <div className="dropdown-menu">
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    onExportMarkdown();
                  }}
                >
                  <Download size={13} />
                  <span>Export Markdown (.md)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    onExportLatex();
                  }}
                >
                  <Download size={13} />
                  <span>Export LaTeX (.tex)</span>
                </button>
                <div className="dropdown-divider" />
                <button type="button" onClick={handleCopy}>
                  <Copy size={13} />
                  <span>Copy Markdown</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {isTranslating && (
        <div className="status-banner info">
          <Loader2 size={14} className="spin" />
          <span>{progressText || 'Translating Lean 4 into mathematical prose…'}</span>
        </div>
      )}

      {errorMessage && (
        <div className="status-banner error">
          <AlertCircle size={15} />
          <span className="error-text">{errorMessage}</span>
          {errorMessage.toLowerCase().includes('settings') && (
            <button type="button" className="banner-link" onClick={onOpenSettings}>
              Open Settings
            </button>
          )}
        </div>
      )}

      <div className="review-scroll" onMouseLeave={() => onHoverRange(null)}>
        <article className="review-article">
          <header className="review-doc-header">
            <h1 className="review-doc-title">{review.title}</h1>
            {review.summary && (
              <MathMarkdown content={review.summary} className="review-doc-summary" />
            )}
            {isOutlineOnly && !isTranslating && (
              <div className="outline-callout">
                <div>
                  <strong>Structural Preview:</strong> Showing parsed Lean 4 declarations and
                  docstrings. Click <strong>Translate with AI</strong> to generate rich
                  mathematical prose, LaTeX formulas, and step-by-step proof explanations.
                </div>
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => onTranslate(false)}
                >
                  <Sparkles size={13} />
                  <span>Translate Now</span>
                </button>
              </div>
            )}
          </header>

          <div className="review-sections">
            {review.sections.map((sec) => {
              const meta = KIND_META[sec.kind] || KIND_META.remark;
              const secSelected =
                activeRange !== null &&
                (activeRange.sectionId === sec.id ||
                  (activeRange.source === 'code' &&
                    rangesOverlap(sec.startLine, sec.endLine, activeRange)));
              const secHovered =
                !secSelected &&
                hoverRange !== null &&
                rangesOverlap(sec.startLine, sec.endLine, hoverRange);
              const lineTag =
                sec.startLine === sec.endLine
                  ? `L${sec.startLine}`
                  : `L${sec.startLine}–L${sec.endLine}`;

              return (
                <section
                  key={sec.id}
                  ref={(el) => {
                    if (el) sectionRefs.current.set(sec.id, el);
                    else sectionRefs.current.delete(sec.id);
                  }}
                  className={`review-card card-${sec.kind} ${secSelected ? 'selected' : ''} ${
                    secHovered ? 'hovered' : ''
                  }`}
                  onClick={() =>
                    onSelectRange({
                      startLine: sec.startLine,
                      endLine: sec.endLine,
                      sectionId: sec.id,
                      source: 'prose',
                    })
                  }
                  onMouseEnter={() =>
                    onHoverRange({
                      startLine: sec.startLine,
                      endLine: sec.endLine,
                      sectionId: sec.id,
                      source: 'prose',
                    })
                  }
                >
                  <div className="card-header">
                    <div className="card-header-left">
                      <span className={`kind-badge ${meta.className}`}>{meta.label}</span>
                      <h2 className="card-title">{sec.displayTitle}</h2>
                    </div>
                    <div className="card-header-right">
                      {sec.name && sec.name !== sec.displayTitle && (
                        <code className="lean-ident" title="Lean identifier">
                          {sec.name}
                        </code>
                      )}
                      <span className="line-pill" title="Click to jump to Lean lines">
                        {lineTag}
                      </span>
                    </div>
                  </div>

                  {sec.statementMarkdown && (
                    <MathMarkdown
                      content={sec.statementMarkdown}
                      className="card-statement"
                    />
                  )}

                  {sec.intuition && (
                    <div className="intuition-box">
                      <Lightbulb size={14} className="intuition-icon" />
                      <MathMarkdown content={sec.intuition} className="intuition-text" />
                    </div>
                  )}

                  {sec.proofSteps.length > 0 && (
                    <div className="proof-block">
                      <div className="proof-heading">Proof</div>
                      <ol className="proof-steps">
                        {sec.proofSteps.map((step) => {
                          const stepSelected =
                            activeRange !== null &&
                            (activeRange.stepId === step.id ||
                              (activeRange.source === 'code' &&
                                rangesOverlap(step.startLine, step.endLine, activeRange)));
                          const stepHovered =
                            !stepSelected &&
                            hoverRange !== null &&
                            rangesOverlap(step.startLine, step.endLine, hoverRange);
                          const stepTag =
                            step.startLine === step.endLine
                              ? `L${step.startLine}`
                              : `L${step.startLine}–L${step.endLine}`;

                          return (
                            <li
                              key={step.id}
                              ref={(el) => {
                                if (el) stepRefs.current.set(step.id, el);
                                else stepRefs.current.delete(step.id);
                              }}
                              className={`proof-step ${stepSelected ? 'selected' : ''} ${
                                stepHovered ? 'hovered' : ''
                              }`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectRange({
                                  startLine: step.startLine,
                                  endLine: step.endLine,
                                  sectionId: sec.id,
                                  stepId: step.id,
                                  source: 'prose',
                                });
                              }}
                              onMouseEnter={(e) => {
                                e.stopPropagation();
                                onHoverRange({
                                  startLine: step.startLine,
                                  endLine: step.endLine,
                                  sectionId: sec.id,
                                  stepId: step.id,
                                  source: 'prose',
                                });
                              }}
                            >
                              <div className="step-header">
                                <span className="step-label">{step.label}</span>
                                <span className="step-line-pill">{stepTag}</span>
                              </div>
                              <MathMarkdown
                                content={step.explanationMarkdown}
                                className="step-body"
                              />
                            </li>
                          );
                        })}
                      </ol>
                      <div className="qed-mark" aria-hidden="true">
                        ∎
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </article>
      </div>
    </section>
  );
};
