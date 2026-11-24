import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileCode2,
  FolderOpen,
  Info,
  PanelLeft,
  Settings as SettingsIcon,
  Sun,
  Moon,
} from 'lucide-react';
import {
  AppSettings,
  DEFAULT_SETTINGS,
  DetailLevel,
  FileTreeNode,
  LeanVerifyResult,
  LineExplanation,
  LineRange,
  OpenDocument,
  ReviewDocument,
  SemanticAuditReport,
} from './types';
import { parseLeanBlocks } from './lib/leanParser';
import { runStaticLeanAudit } from './lib/leanVerify';
import {
  buildInstantOutline,
  explainLeanLineWithAi,
  providerRequiresApiKey,
  runSemanticAuditWithAi,
  translateLeanFile,
} from './lib/translator';
import { exportToLatex, exportToMarkdown } from './lib/exporter';
import { SAMPLE_LEAN_FILES } from './lib/samples';
import {
  exportDocumentFile,
  isNativeMacApp,
  loadSettings,
  onNativeEvent,
  openLeanFileDialog,
  openLeanFolderDialog,
  readLocalFile,
  saveSettings,
  verifyLeanWithCompiler,
} from './lib/bridge';
import { Sidebar } from './components/Sidebar';
import { LeanCodePane } from './components/LeanCodePane';
import { InspectorTab } from './components/LeanInspectorDrawer';
import { ReviewPane } from './components/ReviewPane';
import { SettingsModal } from './components/SettingsModal';
import { AboutModal } from './components/AboutModal';

const INITIAL_SAMPLE = SAMPLE_LEAN_FILES[0];

export const App: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [rootName, setRootName] = useState<string | null>(null);
  const [fileTree, setFileTree] = useState<FileTreeNode[]>([]);
  const [activeDoc, setActiveDoc] = useState<OpenDocument>(INITIAL_SAMPLE.doc);
  const [detailLevel, setDetailLevel] = useState<DetailLevel>('standard');
  const [review, setReview] = useState<ReviewDocument>(
    INITIAL_SAMPLE.precomputedReview.standard!
  );
  const [isEditingCode, setIsEditingCode] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [activeRange, setActiveRange] = useState<LineRange | null>(null);
  const [hoverRange, setHoverRange] = useState<LineRange | null>(null);

  // Interactive Syntax Learning & Verification state
  const [selectedLine, setSelectedLine] = useState<number | null>(14);
  const [selectedToken, setSelectedToken] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('learn');
  const [verifyResult, setVerifyResult] = useState<LeanVerifyResult | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [semanticAudit, setSemanticAudit] = useState<SemanticAuditReport | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [lineExplanation, setLineExplanation] = useState<LineExplanation | null>(null);
  const [isExplainingLine, setIsExplainingLine] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);

  // Split pane resize ratio (percentage for left code pane)
  const [splitRatio, setSplitRatio] = useState(48);
  const draggingSplitRef = useRef(false);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const blocks = useMemo(() => parseLeanBlocks(activeDoc.content), [activeDoc.content]);
  const staticAudit = useMemo(() => runStaticLeanAudit(activeDoc.content), [activeDoc.content]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  // Load persisted settings on startup
  useEffect(() => {
    loadSettings().then((loaded) => {
      setSettings(loaded);
      setDetailLevel(loaded.detailLevel);
    });
  }, []);

  // Apply light/dark theme attribute on <html>
  useEffect(() => {
    const apply = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const effective =
        settings.theme === 'system' ? (prefersDark ? 'dark' : 'light') : settings.theme;
      document.documentElement.setAttribute('data-theme', effective);
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [settings.theme]);

  const persistSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next).catch(() => {});
  }, []);

  const addRecentFile = useCallback(
    (name: string, path: string) => {
      setSettings((prev) => {
        const filtered = prev.recentFiles.filter((r) => r.path !== path);
        const next: AppSettings = {
          ...prev,
          recentFiles: [{ name, path }, ...filtered].slice(0, 8),
        };
        saveSettings(next).catch(() => {});
        return next;
      });
    },
    []
  );

  const runTranslation = useCallback(
    async (
      docToTranslate: OpenDocument,
      level: DetailLevel,
      forceRefresh = false,
      currentSettings?: AppSettings
    ) => {
      const cfg = currentSettings ?? settings;
      abortControllerRef.current?.abort();
      const ctrl = new AbortController();
      abortControllerRef.current = ctrl;

      setIsTranslating(true);
      setErrorMessage(null);
      setProgressText(`Analyzing ${docToTranslate.name}…`);

      try {
        const translated = await translateLeanFile({
          fileName: docToTranslate.name,
          source: docToTranslate.content,
          settings: cfg,
          detailLevel: level,
          forceRefresh,
          signal: ctrl.signal,
          onProgress: ({ currentChunk, totalChunks, partialDoc }) => {
            if (totalChunks > 1) {
              setProgressText(
                `Translating section ${currentChunk} of ${totalChunks} with ${cfg.providers[cfg.provider].model}…`
              );
            } else {
              setProgressText(
                `Translating with ${cfg.providers[cfg.provider].model}…`
              );
            }
            if (partialDoc) {
              setReview(partialDoc);
            }
          },
        });
        setReview(translated);
        setProgressText(null);
      } catch (err) {
        if (ctrl.signal.aborted) {
          setProgressText(null);
        } else {
          setErrorMessage(err instanceof Error ? err.message : String(err));
        }
      } finally {
        setIsTranslating(false);
        setProgressText(null);
      }
    },
    [settings]
  );

  const openDocument = useCallback(
    (doc: OpenDocument, precomputed?: ReviewDocument) => {
      abortControllerRef.current?.abort();
      setIsTranslating(false);
      setErrorMessage(null);
      setActiveRange(null);
      setHoverRange(null);
      setSelectedLine(null);
      setSelectedToken(null);
      setVerifyResult(null);
      setSemanticAudit(null);
      setAuditError(null);
      setLineExplanation(null);
      setExplainError(null);
      setActiveDoc(doc);
      setIsEditingCode(Boolean(doc.isScratchpad));

      if (precomputed) {
        setReview(precomputed);
      } else {
        const outline = buildInstantOutline(doc.name, doc.content, detailLevel);
        setReview(outline);
        if (settings.autoTranslateOnOpen && doc.content.trim().length > 0) {
          runTranslation(doc, detailLevel, false);
        }
      }
    },
    [detailLevel, settings.autoTranslateOnOpen, runTranslation]
  );

  const handleOpenFile = useCallback(async () => {
    try {
      const res = await openLeanFileDialog();
      if (!res) return;
      addRecentFile(res.name, res.path);
      openDocument({
        id: `file:${res.path}`,
        name: res.name,
        path: res.path,
        content: res.content,
        modifiedAt: res.modifiedAt,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, [addRecentFile, openDocument]);

  const handleOpenFolder = useCallback(async () => {
    try {
      const res = await openLeanFolderDialog();
      if (!res) return;
      setRootName(res.rootName);
      setFileTree(res.tree);
      setSidebarOpen(true);
      if (res.firstFile) {
        addRecentFile(res.firstFile.name, res.firstFile.path);
        openDocument({
          id: `file:${res.firstFile.path}`,
          name: res.firstFile.name,
          path: res.firstFile.path,
          content: res.firstFile.content,
          modifiedAt: res.firstFile.modifiedAt,
        });
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, [addRecentFile, openDocument]);

  const handleSelectLocalPath = useCallback(
    async (filePath: string) => {
      try {
        const res = await readLocalFile(filePath);
        addRecentFile(res.name, res.path);
        openDocument({
          id: `file:${res.path}`,
          name: res.name,
          path: res.path,
          content: res.content,
          modifiedAt: res.modifiedAt,
        });
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : String(err));
      }
    },
    [addRecentFile, openDocument]
  );

  const handleSelectSample = useCallback(
    (sampleId: string) => {
      const entry = SAMPLE_LEAN_FILES.find((s) => s.doc.id === sampleId);
      if (!entry) return;
      const pre = entry.precomputedReview[detailLevel] ?? entry.precomputedReview.standard;
      openDocument(entry.doc, pre);
    },
    [detailLevel, openDocument]
  );

  const handleNewScratchpad = useCallback(() => {
    openDocument({
      id: `scratchpad-${Date.now()}`,
      name: 'Scratchpad.lean',
      content: `-- Paste any Lean 4 theorem or proof here, then click "Translate with AI"\n\ntheorem add_comm_example (a b : Nat) : a + b = b + a := by\n  omega\n`,
      isScratchpad: true,
    });
  }, [openDocument]);

  const handleReloadFromDisk = useCallback(async () => {
    if (!activeDoc.path) return;
    try {
      const res = await readLocalFile(activeDoc.path);
      setActiveDoc((prev) => ({ ...prev, content: res.content, modifiedAt: res.modifiedAt }));
      showToast(`Reloaded ${res.name} from disk`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, [activeDoc.path, showToast]);

  const handleChangeDetailLevel = useCallback(
    (nextLevel: DetailLevel) => {
      setDetailLevel(nextLevel);
      const nextSettings = { ...settings, detailLevel: nextLevel };
      persistSettings(nextSettings);

      // If current review is already an AI translation, automatically re-translate at the new level
      if (review.provider && review.provider !== 'outline' && review.provider !== 'sample') {
        runTranslation(activeDoc, nextLevel, false, nextSettings);
      } else if (activeDoc.isSample) {
        const sample = SAMPLE_LEAN_FILES.find((s) => s.doc.id === activeDoc.id);
        const pre = sample?.precomputedReview[nextLevel];
        if (pre) {
          setReview(pre);
        } else {
          // Prompt-ready: if user has a key or Ollama selected, translate; else show outline
          const cfg = nextSettings.providers[nextSettings.provider];
          if (!providerRequiresApiKey(nextSettings.provider, cfg.baseUrl) || cfg.apiKey.trim()) {
            runTranslation(activeDoc, nextLevel, false, nextSettings);
          } else {
            setReview(buildInstantOutline(activeDoc.name, activeDoc.content, nextLevel));
          }
        }
      }
    },
    [activeDoc, persistSettings, review.provider, runTranslation, settings]
  );

  const handleExportMarkdown = useCallback(async () => {
    const md = exportToMarkdown(review, activeDoc.name);
    const base = activeDoc.name.replace(/\.lean$/i, '');
    try {
      const res = await exportDocumentFile(`${base}.md`, md, 'md');
      if (res.saved) showToast(`Exported ${base}.md`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, [activeDoc.name, review, showToast]);

  const handleExportLatex = useCallback(async () => {
    const tex = exportToLatex(review, activeDoc.name);
    const base = activeDoc.name.replace(/\.lean$/i, '');
    try {
      const res = await exportDocumentFile(`${base}.tex`, tex, 'tex');
      if (res.saved) showToast(`Exported ${base}.tex`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, [activeDoc.name, review, showToast]);

  const handleCopyMarkdown = useCallback(() => {
    const md = exportToMarkdown(review, activeDoc.name);
    navigator.clipboard?.writeText(md).then(() => {
      showToast('Copied Markdown to clipboard');
    });
  }, [activeDoc.name, review, showToast]);

  const handleRunVerify = useCallback(async () => {
    setIsVerifying(true);
    try {
      const res = await verifyLeanWithCompiler(activeDoc.content, activeDoc.path);
      setVerifyResult(res);
    } catch (err) {
      setVerifyResult({
        ranCompiler: false,
        compilerMessage: err instanceof Error ? err.message : String(err),
        diagnostics: [],
      });
    } finally {
      setIsVerifying(false);
    }
  }, [activeDoc.content, activeDoc.path]);

  const handleRunSemanticAudit = useCallback(async () => {
    setIsAuditing(true);
    setAuditError(null);
    try {
      const report = await runSemanticAuditWithAi({
        fileName: activeDoc.name,
        source: activeDoc.content,
        settings,
      });
      setSemanticAudit(report);
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsAuditing(false);
    }
  }, [activeDoc.content, activeDoc.name, settings]);

  const handleExplainLine = useCallback(
    async (lineNumber: number, question?: string) => {
      setIsExplainingLine(true);
      setExplainError(null);
      try {
        const exp = await explainLeanLineWithAi({
          fileName: activeDoc.name,
          source: activeDoc.content,
          lineNumber,
          question,
          settings,
        });
        setLineExplanation(exp);
      } catch (err) {
        setExplainError(err instanceof Error ? err.message : String(err));
      } finally {
        setIsExplainingLine(false);
      }
    },
    [activeDoc.content, activeDoc.name, settings]
  );

  // Synchronize code line clicks -> find matching proof step or section
  const resolveCodeLineRange = useCallback(
    (lineNum: number): LineRange => {
      for (const sec of review.sections) {
        for (const step of sec.proofSteps) {
          if (lineNum >= step.startLine && lineNum <= step.endLine) {
            return {
              startLine: step.startLine,
              endLine: step.endLine,
              sectionId: sec.id,
              stepId: step.id,
              source: 'code',
            };
          }
        }
      }
      for (const sec of review.sections) {
        if (lineNum >= sec.startLine && lineNum <= sec.endLine) {
          return {
            startLine: sec.startLine,
            endLine: sec.endLine,
            sectionId: sec.id,
            source: 'code',
          };
        }
      }
      return { startLine: lineNum, endLine: lineNum, source: 'code' };
    },
    [review.sections]
  );

  // Native macOS menu events & Finder open-file events
  useEffect(() => {
    const unsubs = [
      onNativeEvent('menu:openFile', () => handleOpenFile()),
      onNativeEvent('menu:openFolder', () => handleOpenFolder()),
      onNativeEvent('menu:newScratchpad', () => handleNewScratchpad()),
      onNativeEvent('menu:translate', () => runTranslation(activeDoc, detailLevel, true)),
      onNativeEvent('menu:verifyLean', () => {
        setInspectorTab('verify');
        setInspectorOpen(true);
        handleRunVerify();
      }),
      onNativeEvent('menu:exportMarkdown', () => handleExportMarkdown()),
      onNativeEvent('menu:exportLatex', () => handleExportLatex()),
      onNativeEvent('menu:openSettings', () => setSettingsOpen(true)),
      onNativeEvent('menu:openAbout', () => setAboutOpen(true)),
      onNativeEvent('menu:toggleSidebar', () => setSidebarOpen((s) => !s)),
      onNativeEvent('menu:setDetailLevel', (payload) => {
        if (typeof payload === 'string') {
          handleChangeDetailLevel(payload as DetailLevel);
        }
      }),
      onNativeEvent('file:openedExternal', (payload) => {
        const f = payload as { path: string; name: string; content: string; modifiedAt?: number };
        if (f && f.path && typeof f.content === 'string') {
          addRecentFile(f.name, f.path);
          openDocument({
            id: `file:${f.path}`,
            name: f.name,
            path: f.path,
            content: f.content,
            modifiedAt: f.modifiedAt,
          });
        }
      }),
    ];
    return () => unsubs.forEach((u) => u());
  }, [
    activeDoc,
    addRecentFile,
    detailLevel,
    handleChangeDetailLevel,
    handleExportLatex,
    handleExportMarkdown,
    handleNewScratchpad,
    handleOpenFile,
    handleOpenFolder,
    handleRunVerify,
    openDocument,
    runTranslation,
  ]);

  // Keyboard shortcuts (works both in browser and macOS webview)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const key = e.key.toLowerCase();
      if (key === ',') {
        e.preventDefault();
        setSettingsOpen(true);
      } else if (key === 'b') {
        e.preventDefault();
        setSidebarOpen((s) => !s);
      } else if (key === 'o' && e.shiftKey) {
        e.preventDefault();
        handleOpenFolder();
      } else if (key === 'o') {
        e.preventDefault();
        handleOpenFile();
      } else if (key === 'r' && !e.shiftKey) {
        e.preventDefault();
        runTranslation(activeDoc, detailLevel, true);
      } else if (key === 'e' && e.shiftKey) {
        e.preventDefault();
        handleExportLatex();
      } else if (key === 'e') {
        e.preventDefault();
        handleExportMarkdown();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeDoc,
    detailLevel,
    handleExportLatex,
    handleExportMarkdown,
    handleOpenFile,
    handleOpenFolder,
    runTranslation,
  ]);

  // Drag-and-drop .lean files onto the window
  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer.files?.[0];
      if (!file) return;
      const text = await file.text();
      openDocument({
        id: `drop-${Date.now()}`,
        name: file.name,
        content: text,
      });
    },
    [openDocument]
  );

  // Split pane dragging
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!draggingSplitRef.current || !workspaceRef.current) return;
      const rect = workspaceRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitRatio(Math.max(25, Math.min(72, pct)));
    };
    const onUp = () => {
      draggingSplitRef.current = false;
      document.body.classList.remove('resizing');
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const toggleQuickTheme = () => {
    const current = document.documentElement.getAttribute('data-theme');
    const nextTheme = current === 'dark' ? 'light' : 'dark';
    persistSettings({ ...settings, theme: nextTheme });
  };

  const nativeMode = isNativeMacApp();

  const providerDisplayLabel = (p: AppSettings['provider']): string => {
    switch (p) {
      case 'claude_cli':
        return 'CLAUDE SUB';
      case 'codex_cli':
        return 'CHATGPT SUB';
      case 'gemini_cli':
        return 'GEMINI SUB';
      default:
        return p.toUpperCase();
    }
  };

  return (
    <div
      className={`app-shell ${nativeMode ? 'native-mac' : ''}`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className={`icon-btn ${sidebarOpen ? 'active' : ''}`}
            onClick={() => setSidebarOpen((s) => !s)}
            title="Toggle sidebar (⌘B)"
          >
            <PanelLeft size={16} />
          </button>
          <div className="brand">
            <span className="brand-mark">⊢</span>
            <span className="brand-name">Lean Reviewer</span>
          </div>
          <div className="topbar-divider" />
          <button
            type="button"
            className="toolbar-btn"
            onClick={handleOpenFile}
            title="Open .lean file (⌘O)"
          >
            <FileCode2 size={14} />
            <span>Open File</span>
          </button>
          <button
            type="button"
            className="toolbar-btn"
            onClick={handleOpenFolder}
            title="Open Lean project folder (⌘⇧O)"
          >
            <FolderOpen size={14} />
            <span>Open Folder</span>
          </button>
        </div>

        <div className="topbar-right">
          <span className="provider-pill" title="Current AI Provider">
            {providerDisplayLabel(settings.provider)} · {settings.providers[settings.provider].model}
          </span>
          <button
            type="button"
            className="icon-btn"
            onClick={toggleQuickTheme}
            title="Switch light / dark theme"
          >
            {settings.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <button
            type="button"
            className="toolbar-btn"
            onClick={() => setSettingsOpen(true)}
            title="AI Provider & App Settings (⌘,)"
          >
            <SettingsIcon size={14} />
            <span>Settings</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setAboutOpen(true)}
            title="About Lean Reviewer & Support"
            aria-label="About Lean Reviewer"
          >
            <Info size={15} />
          </button>
        </div>
      </header>

      <div className="main-area">
        {sidebarOpen && (
          <Sidebar
            rootName={rootName}
            fileTree={fileTree}
            recentFiles={settings.recentFiles}
            activeDoc={activeDoc}
            onOpenFile={handleOpenFile}
            onOpenFolder={handleOpenFolder}
            onNewScratchpad={handleNewScratchpad}
            onSelectLocalPath={handleSelectLocalPath}
            onSelectSample={handleSelectSample}
          />
        )}

        <div className="split-workspace" ref={workspaceRef}>
          <div className="split-left" style={{ width: `${splitRatio}%` }}>
            <LeanCodePane
              fileName={activeDoc.name}
              filePath={activeDoc.path}
              code={activeDoc.content}
              blocks={blocks}
              fontSize={settings.fontSize}
              isEditing={isEditingCode}
              activeRange={activeRange}
              hoverRange={hoverRange}
              selectedLine={selectedLine}
              selectedToken={selectedToken}
              inspectorOpen={inspectorOpen}
              inspectorTab={inspectorTab}
              staticAudit={staticAudit}
              verifyResult={verifyResult}
              isVerifying={isVerifying}
              semanticAudit={semanticAudit}
              isAuditing={isAuditing}
              auditError={auditError}
              lineExplanation={lineExplanation}
              isExplainingLine={isExplainingLine}
              explainError={explainError}
              onToggleEdit={() => setIsEditingCode((e) => !e)}
              onChangeCode={(nextCode) => {
                setActiveDoc((prev) => ({ ...prev, content: nextCode }));
                setVerifyResult(null);
              }}
              onSelectLine={(lineNum, tokenText) => {
                setSelectedLine(lineNum);
                setSelectedToken(tokenText ?? null);
                setActiveRange(resolveCodeLineRange(lineNum));
                if (tokenText && inspectorTab !== 'learn') {
                  setInspectorTab('learn');
                }
              }}
              onHoverLine={(lineNum) =>
                setHoverRange(lineNum === null ? null : resolveCodeLineRange(lineNum))
              }
              onReloadFromDisk={activeDoc.path ? handleReloadFromDisk : undefined}
              onToggleInspector={() => setInspectorOpen((o) => !o)}
              onChangeInspectorTab={setInspectorTab}
              onExplainLine={handleExplainLine}
              onRunVerify={handleRunVerify}
              onRunSemanticAudit={handleRunSemanticAudit}
              onJumpToRange={(range) => {
                setSelectedLine(range.startLine);
                setActiveRange(range);
              }}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          </div>

          <div
            className="split-resizer"
            role="separator"
            aria-orientation="vertical"
            title="Drag to resize panes"
            onMouseDown={() => {
              draggingSplitRef.current = true;
              document.body.classList.add('resizing');
            }}
          />

          <div className="split-right" style={{ width: `${100 - splitRatio}%` }}>
            <ReviewPane
              review={review}
              detailLevel={detailLevel}
              isTranslating={isTranslating}
              progressText={progressText}
              errorMessage={errorMessage}
              activeRange={activeRange}
              hoverRange={hoverRange}
              onChangeDetailLevel={handleChangeDetailLevel}
              onTranslate={(force) => runTranslation(activeDoc, detailLevel, Boolean(force))}
              onCancelTranslate={() => abortControllerRef.current?.abort()}
              onOpenSettings={() => setSettingsOpen(true)}
              onSelectRange={(range) => {
                setActiveRange(range);
                setSelectedLine(range.startLine);
                setSelectedToken(null);
              }}
              onHoverRange={(range) => setHoverRange(range)}
              onExportMarkdown={handleExportMarkdown}
              onExportLatex={handleExportLatex}
              onCopyMarkdown={handleCopyMarkdown}
            />
          </div>
        </div>
      </div>

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onSave={persistSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {aboutOpen && <AboutModal onClose={() => setAboutOpen(false)} />}

      {toastMessage && <div className="toast">{toastMessage}</div>}
    </div>
  );
};
