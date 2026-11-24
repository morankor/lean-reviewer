import {
  AppSettings,
  CliStatusInfo,
  DEFAULT_SETTINGS,
  FileTreeNode,
  LeanVerifyResult,
  ProviderId,
  ReviewDocument,
} from '../types';

export interface OpenedFileResult {
  path: string;
  name: string;
  content: string;
  modifiedAt?: number;
}

export interface OpenedFolderResult {
  rootPath: string;
  rootName: string;
  tree: FileTreeNode[];
  firstFile?: OpenedFileResult;
}

export interface LlmRequestPayload {
  requestId: string;
  provider: ProviderId;
  apiKey: string;
  model: string;
  baseUrl?: string;
  systemPrompt: string;
  userPrompt: string;
  jsonMode?: boolean;
}

export interface LlmResponseResult {
  text: string;
  usage?: { inputTokens?: number; outputTokens?: number };
}

declare global {
  interface Window {
    webkit?: {
      messageHandlers?: {
        nativeBridge?: {
          postMessage: (msg: unknown) => void;
        };
      };
    };
    __nativeBridgeResolve?: (id: string, ok: boolean, payload: unknown) => void;
    __nativeEventDispatch?: (eventName: string, payload: unknown) => void;
  }
}

export function isNativeMacApp(): boolean {
  return Boolean(window.webkit?.messageHandlers?.nativeBridge);
}

type PendingResolver = {
  resolve: (val: unknown) => void;
  reject: (err: Error) => void;
};

const pendingCalls = new Map<string, PendingResolver>();
const eventListeners = new Map<string, Set<(payload: unknown) => void>>();
let callSeq = 0;

if (typeof window !== 'undefined') {
  window.__nativeBridgeResolve = (id: string, ok: boolean, payload: unknown) => {
    const entry = pendingCalls.get(id);
    if (!entry) return;
    pendingCalls.delete(id);
    if (ok) {
      entry.resolve(payload);
    } else {
      const msg =
        typeof payload === 'string'
          ? payload
          : (payload as { error?: string })?.error || 'Native bridge error';
      entry.reject(new Error(msg));
    }
  };

  window.__nativeEventDispatch = (eventName: string, payload: unknown) => {
    const set = eventListeners.get(eventName);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(payload);
      } catch (err) {
        console.error('Native event handler failed:', err);
      }
    }
  };
}

export function onNativeEvent(
  eventName: string,
  handler: (payload: unknown) => void
): () => void {
  if (!eventListeners.has(eventName)) {
    eventListeners.set(eventName, new Set());
  }
  eventListeners.get(eventName)!.add(handler);
  return () => {
    eventListeners.get(eventName)?.delete(handler);
  };
}

function invokeNative<T>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const handler = window.webkit?.messageHandlers?.nativeBridge;
    if (!handler) {
      reject(new Error('Native macOS bridge not available'));
      return;
    }
    const id = `req-${++callSeq}-${Date.now()}`;
    pendingCalls.set(id, {
      resolve: (v) => resolve(v as T),
      reject,
    });
    handler.postMessage({ id, action, params });
  });
}

// Browser fallback helpers
const SETTINGS_LS_KEY = 'lean-reviewer-settings-v1';
const CACHE_LS_PREFIX = 'lean-reviewer-cache-v1:';

export async function loadSettings(): Promise<AppSettings> {
  if (isNativeMacApp()) {
    try {
      const raw = await invokeNative<Partial<AppSettings> | null>('loadSettings');
      if (raw) return mergeSettings(raw);
    } catch {
      // fall through to defaults
    }
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const str = localStorage.getItem(SETTINGS_LS_KEY);
    if (str) return mergeSettings(JSON.parse(str));
  } catch {
    // ignore
  }
  return { ...DEFAULT_SETTINGS };
}

function mergeSettings(raw: Partial<AppSettings>): AppSettings {
  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    providers: {
      gemini: { ...DEFAULT_SETTINGS.providers.gemini, ...(raw.providers?.gemini ?? {}) },
      openai: { ...DEFAULT_SETTINGS.providers.openai, ...(raw.providers?.openai ?? {}) },
      anthropic: { ...DEFAULT_SETTINGS.providers.anthropic, ...(raw.providers?.anthropic ?? {}) },
      ollama: { ...DEFAULT_SETTINGS.providers.ollama, ...(raw.providers?.ollama ?? {}) },
      claude_cli: { ...DEFAULT_SETTINGS.providers.claude_cli, ...(raw.providers?.claude_cli ?? {}) },
      codex_cli: { ...DEFAULT_SETTINGS.providers.codex_cli, ...(raw.providers?.codex_cli ?? {}) },
      gemini_cli: { ...DEFAULT_SETTINGS.providers.gemini_cli, ...(raw.providers?.gemini_cli ?? {}) },
    },
    recentFiles: Array.isArray(raw.recentFiles) ? raw.recentFiles : [],
  };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  if (isNativeMacApp()) {
    await invokeNative('saveSettings', { settings });
    return;
  }
  try {
    localStorage.setItem(SETTINGS_LS_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

export async function loadCachedReview(cacheKey: string): Promise<ReviewDocument | null> {
  if (isNativeMacApp()) {
    try {
      return await invokeNative<ReviewDocument | null>('loadCache', { key: cacheKey });
    } catch {
      return null;
    }
  }
  try {
    const str = localStorage.getItem(CACHE_LS_PREFIX + cacheKey);
    return str ? (JSON.parse(str) as ReviewDocument) : null;
  } catch {
    return null;
  }
}

export async function saveCachedReview(cacheKey: string, doc: ReviewDocument): Promise<void> {
  if (isNativeMacApp()) {
    try {
      await invokeNative('saveCache', { key: cacheKey, doc });
    } catch {
      // non-fatal
    }
    return;
  }
  try {
    localStorage.setItem(CACHE_LS_PREFIX + cacheKey, JSON.stringify(doc));
  } catch {
    // non-fatal
  }
}

export async function openLeanFileDialog(): Promise<OpenedFileResult | null> {
  if (isNativeMacApp()) {
    return invokeNative<OpenedFileResult | null>('openFile');
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.lean,.txt,text/plain';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      const content = await file.text();
      resolve({ path: file.name, name: file.name, content, modifiedAt: file.lastModified });
    };
    input.click();
  });
}

export async function openLeanFolderDialog(): Promise<OpenedFolderResult | null> {
  if (isNativeMacApp()) {
    return invokeNative<OpenedFolderResult | null>('openFolder');
  }
  // Browser fallback using webkitdirectory
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.setAttribute('webkitdirectory', '');
    input.multiple = true;
    input.onchange = async () => {
      const files = Array.from(input.files ?? []).filter((f) => f.name.endsWith('.lean'));
      if (files.length === 0) return resolve(null);
      const tree: FileTreeNode[] = files.map((f) => ({
        name: f.webkitRelativePath || f.name,
        path: f.webkitRelativePath || f.name,
        isDirectory: false,
      }));
      const first = files[0];
      resolve({
        rootPath: first.webkitRelativePath.split('/')[0] || 'Folder',
        rootName: first.webkitRelativePath.split('/')[0] || 'Folder',
        tree,
        firstFile: {
          path: first.webkitRelativePath || first.name,
          name: first.name,
          content: await first.text(),
          modifiedAt: first.lastModified,
        },
      });
    };
    input.click();
  });
}

export async function readLocalFile(path: string): Promise<OpenedFileResult> {
  if (isNativeMacApp()) {
    return invokeNative<OpenedFileResult>('readFile', { path });
  }
  throw new Error('Reading arbitrary paths is only supported in the macOS desktop app.');
}

export async function exportDocumentFile(
  defaultFileName: string,
  content: string,
  extension: 'md' | 'tex'
): Promise<{ saved: boolean; path?: string }> {
  if (isNativeMacApp()) {
    return invokeNative<{ saved: boolean; path?: string }>('exportFile', {
      defaultFileName,
      content,
      extension,
    });
  }
  // Browser download fallback
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = defaultFileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return { saved: true, path: defaultFileName };
}

export async function listOllamaModels(baseUrl = 'http://localhost:11434'): Promise<string[]> {
  if (isNativeMacApp()) {
    return invokeNative<string[]>('listOllamaModels', { baseUrl });
  }
  const cleanUrl = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${cleanUrl}/api/tags`);
  if (!res.ok) throw new Error(`Ollama returned HTTP ${res.status}`);
  const data = (await res.json()) as { models?: { name: string }[] };
  return (data.models ?? []).map((m) => m.name);
}

export async function detectSubscriptionClis(): Promise<CliStatusInfo[]> {
  if (isNativeMacApp()) {
    return invokeNative<CliStatusInfo[]>('detectSubscriptionClis');
  }
  return [
    { id: 'claude_cli', binary: 'claude', installed: false },
    { id: 'codex_cli', binary: 'codex', installed: false },
    { id: 'gemini_cli', binary: 'gemini', installed: false },
  ];
}

export async function cancelLlmRequest(requestId: string): Promise<void> {
  if (isNativeMacApp()) {
    await invokeNative('cancelLlm', { requestId }).catch(() => {});
  }
}

export async function verifyLeanWithCompiler(
  content: string,
  path?: string
): Promise<LeanVerifyResult> {
  if (isNativeMacApp()) {
    return invokeNative<LeanVerifyResult>('verifyLean', {
      content,
      ...(path ? { path } : {}),
    });
  }
  return {
    ranCompiler: false,
    compilerMessage:
      'Live Lean 4 kernel verification runs in the native macOS app (`Lean Reviewer.app`). Static audit checks are still active below.',
    diagnostics: [],
  };
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isNativeMacApp()) {
    await invokeNative('openExternal', { url }).catch(() => {});
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function callLlmProvider(
  payload: LlmRequestPayload,
  signal?: AbortSignal
): Promise<LlmResponseResult> {
  if (isNativeMacApp()) {
    if (signal) {
      signal.addEventListener('abort', () => {
        cancelLlmRequest(payload.requestId);
      });
    }
    return invokeNative<LlmResponseResult>('llmComplete', payload as unknown as Record<string, unknown>);
  }

  const { provider } = payload;
  if (provider === 'claude_cli' || provider === 'codex_cli' || provider === 'gemini_cli') {
    throw new Error(
      'Subscription CLI providers run inside the native macOS app (`Lean Reviewer.app`).'
    );
  }

  // Browser fallback fetch (works for Gemini, OpenAI, Ollama with CORS; Anthropic requires native app)
  const { apiKey, model, baseUrl, systemPrompt, userPrompt, jsonMode } = payload;

  if (provider === 'gemini') {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.2,
          ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    });
    if (!res.ok) throw new Error(`Gemini error (${res.status}): ${await res.text()}`);
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
    return { text };
  }

  if (provider === 'openai') {
    const root = (baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const res = await fetch(`${root}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal,
      body: JSON.stringify({
        model,
        temperature: 0.2,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI error (${res.status}): ${await res.text()}`);
    const data = await res.json();
    return { text: data.choices?.[0]?.message?.content ?? '' };
  }

  if (provider === 'ollama') {
    const root = (baseUrl || 'http://localhost:11434').replace(/\/+$/, '');
    const res = await fetch(`${root}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        model,
        stream: false,
        ...(jsonMode ? { format: 'json' } : {}),
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Ollama error (${res.status}): ${await res.text()}`);
    const data = await res.json();
    return { text: data.message?.content ?? '' };
  }

  // Anthropic
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    signal,
    body: JSON.stringify({
      model,
      max_tokens: 8192,
      temperature: 0.2,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic error (${res.status}): ${await res.text()}`);
  const data = await res.json();
  const text = (data.content ?? [])
    .filter((b: { type: string }) => b.type === 'text')
    .map((b: { text: string }) => b.text)
    .join('');
  return { text };
}
