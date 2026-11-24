import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  RefreshCw,
  Terminal,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppSettings,
  CliStatusInfo,
  DEFAULT_MODELS,
  ProviderId,
  SubscriptionCliProviderId,
  ThemeMode,
} from '../types';
import {
  callLlmProvider,
  detectSubscriptionClis,
  listOllamaModels,
} from '../lib/bridge';

interface SettingsModalProps {
  settings: AppSettings;
  onSave: (next: AppSettings) => void;
  onClose: () => void;
}

interface ProviderMeta {
  name: string;
  desc: string;
  group: 'subscription' | 'local' | 'api';
  needsKey: boolean;
  cliBinary?: string;
  installCmd?: string;
  loginCmd?: string;
}

const PROVIDER_META: Record<ProviderId, ProviderMeta> = {
  claude_cli: {
    name: 'Claude Subscription',
    desc: 'Uses your Claude Pro/Max login via official `claude` CLI (no API key)',
    group: 'subscription',
    needsKey: false,
    cliBinary: 'claude',
    installCmd: 'npm install -g @anthropic-ai/claude-code',
    loginCmd: 'claude',
  },
  codex_cli: {
    name: 'ChatGPT Subscription',
    desc: 'Uses your ChatGPT Plus/Pro login via official `codex` CLI (no API key)',
    group: 'subscription',
    needsKey: false,
    cliBinary: 'codex',
    installCmd: 'npm install -g @openai/codex',
    loginCmd: 'codex login',
  },
  gemini_cli: {
    name: 'Gemini Subscription',
    desc: 'Uses your Google account via official `gemini` CLI (no API key)',
    group: 'subscription',
    needsKey: false,
    cliBinary: 'gemini',
    installCmd: 'npm install -g @google/gemini-cli',
    loginCmd: 'gemini',
  },
  ollama: {
    name: 'Local Ollama',
    desc: '100% private & free using local models on your Mac',
    group: 'local',
    needsKey: false,
  },
  gemini: {
    name: 'Google Gemini API',
    desc: 'Direct Gemini API with API key',
    group: 'api',
    needsKey: true,
  },
  openai: {
    name: 'OpenAI / Local Server',
    desc: 'OpenAI API key, or LM Studio / mlx_lm at http://localhost:… (keyless)',
    group: 'api',
    needsKey: true,
  },
  anthropic: {
    name: 'Anthropic API',
    desc: 'Direct Claude API with API key',
    group: 'api',
    needsKey: true,
  },
};

const GROUPS: { id: ProviderMeta['group']; title: string; providers: ProviderId[] }[] = [
  {
    id: 'subscription',
    title: 'Model Subscriptions (No API Key)',
    providers: ['claude_cli', 'codex_cli', 'gemini_cli'],
  },
  {
    id: 'local',
    title: 'Local Models (Offline & Free)',
    providers: ['ollama'],
  },
  {
    id: 'api',
    title: 'Direct API Keys / Local OpenAI-Compatible Server',
    providers: ['gemini', 'openai', 'anthropic'],
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({ settings, onSave, onClose }) => {
  const [draft, setDraft] = useState<AppSettings>(() => JSON.parse(JSON.stringify(settings)));
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [loadingOllama, setLoadingOllama] = useState(false);
  const [cliStatuses, setCliStatuses] = useState<Record<string, CliStatusInfo>>({});
  const [detectingClis, setDetectingClis] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [testState, setTestState] = useState<{
    status: 'idle' | 'testing' | 'ok' | 'error';
    message?: string;
  }>({ status: 'idle' });

  const activeProvider = draft.provider;
  const activeCfg = draft.providers[activeProvider];
  const providerInfo = PROVIDER_META[activeProvider];
  const isCli = providerInfo.group === 'subscription';
  const activeCliStatus = isCli ? cliStatuses[activeProvider] : undefined;

  const refreshCliDetection = async () => {
    setDetectingClis(true);
    try {
      const list = await detectSubscriptionClis();
      const map: Record<string, CliStatusInfo> = {};
      for (const item of list) {
        map[item.id] = item;
      }
      setCliStatuses(map);
    } catch {
      // ignore
    } finally {
      setDetectingClis(false);
    }
  };

  useEffect(() => {
    refreshCliDetection();
  }, []);

  const updateProviderField = (field: 'apiKey' | 'model' | 'baseUrl', value: string) => {
    setDraft((prev) => ({
      ...prev,
      providers: {
        ...prev.providers,
        [prev.provider]: {
          ...prev.providers[prev.provider],
          [field]: value,
        },
      },
    }));
    setTestState({ status: 'idle' });
  };

  const handleCopyCmd = (cmd: string) => {
    navigator.clipboard?.writeText(cmd);
    setCopiedCmd(cmd);
    setTimeout(() => setCopiedCmd((c) => (c === cmd ? null : c)), 1600);
  };

  const handleRefreshOllama = async () => {
    setLoadingOllama(true);
    try {
      const models = await listOllamaModels(draft.providers.ollama.baseUrl || 'http://localhost:11434');
      setOllamaModels(models);
      if (models.length > 0 && !models.includes(draft.providers.ollama.model)) {
        updateProviderField('model', models[0]);
      }
      setTestState({
        status: 'ok',
        message: models.length
          ? `Found ${models.length} local Ollama model(s).`
          : 'Ollama is running, but no models are pulled yet (run `ollama pull qwen2.5:14b`).',
      });
    } catch (err) {
      setTestState({
        status: 'error',
        message: `Could not reach Ollama: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setLoadingOllama(false);
    }
  };

  const handleTestConnection = async () => {
    setTestState({ status: 'testing' });
    try {
      const res = await callLlmProvider({
        requestId: `test-${Date.now()}`,
        provider: activeProvider,
        apiKey: activeCfg.apiKey.trim(),
        model: activeCfg.model.trim(),
        baseUrl: activeCfg.baseUrl?.trim(),
        systemPrompt: 'Reply with a single short sentence confirming connection.',
        userPrompt: 'Say "Connected to Lean Reviewer" in 5 words or fewer.',
        jsonMode: false,
      });
      setTestState({
        status: 'ok',
        message: res.text.trim().slice(0, 140) || 'Connection succeeded!',
      });
    } catch (err) {
      setTestState({
        status: 'error',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const suggestedModels =
    activeProvider === 'ollama' && ollamaModels.length > 0
      ? ollamaModels
      : DEFAULT_MODELS[activeProvider];

  const isLocalOpenAi =
    activeProvider === 'openai' &&
    Boolean(activeCfg.baseUrl?.trim().match(/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])/i));

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-wide"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="modal-header">
          <h2>Settings</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close settings">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          {GROUPS.map((group) => (
            <div key={group.id} className="form-section">
              <div className="form-label-row">
                <label className="form-label">{group.title}</label>
                {group.id === 'subscription' && (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={refreshCliDetection}
                    disabled={detectingClis}
                  >
                    <RefreshCw size={12} className={detectingClis ? 'spin' : ''} />
                    <span>Re-scan CLIs</span>
                  </button>
                )}
              </div>
              <div className={`provider-grid ${group.providers.length === 3 ? 'cols-3' : group.providers.length === 1 ? 'cols-1' : ''}`}>
                {group.providers.map((pid) => {
                  const meta = PROVIDER_META[pid];
                  const cliStat =
                    meta.group === 'subscription'
                      ? cliStatuses[pid as SubscriptionCliProviderId]
                      : undefined;
                  return (
                    <button
                      key={pid}
                      type="button"
                      className={`provider-card ${activeProvider === pid ? 'active' : ''}`}
                      onClick={() => {
                        setDraft((prev) => ({ ...prev, provider: pid }));
                        setTestState({ status: 'idle' });
                      }}
                    >
                      <div className="provider-head-row">
                        <div className="provider-name">{meta.name}</div>
                        {cliStat && (
                          <span className={`cli-dot-badge ${cliStat.installed ? 'ok' : 'missing'}`}>
                            {cliStat.installed ? 'Ready' : 'Install'}
                          </span>
                        )}
                      </div>
                      <div className="provider-desc">{meta.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="modal-divider" />

          {/* Subscription CLI setup instructions & status */}
          {isCli && (
            <div className="cli-setup-box">
              <div className="cli-setup-head">
                <Terminal size={14} />
                <strong>{providerInfo.name} Setup</strong>
                {activeCliStatus?.installed ? (
                  <span className="cli-dot-badge ok">
                    Found at {activeCliStatus.path}
                  </span>
                ) : (
                  <span className="cli-dot-badge missing">
                    `{providerInfo.cliBinary}` not found in PATH
                  </span>
                )}
              </div>

              {!activeCliStatus?.installed ? (
                <div className="cli-steps">
                  <p className="form-hint">
                    Run these two commands once in Terminal to sign in with your existing
                    subscription (no API key needed), then click <strong>Re-scan CLIs</strong>:
                  </p>
                  <div className="cmd-row">
                    <code>{providerInfo.installCmd}</code>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => handleCopyCmd(providerInfo.installCmd!)}
                      title="Copy install command"
                    >
                      {copiedCmd === providerInfo.installCmd ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </div>
                  <div className="cmd-row">
                    <code>{providerInfo.loginCmd}</code>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => handleCopyCmd(providerInfo.loginCmd!)}
                      title="Copy sign-in command"
                    >
                      {copiedCmd === providerInfo.loginCmd ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="form-hint">
                  Detected <code>{activeCliStatus.version || activeCliStatus.path}</code>. Make
                  sure you have signed in once via <code>{providerInfo.loginCmd}</code> in
                  Terminal, then click <strong>Test Connection</strong> below.
                </p>
              )}

              <div className="form-section" style={{ marginTop: 8 }}>
                <label className="form-label" htmlFor="cli-path-input">
                  Custom CLI Binary Path (Optional)
                </label>
                <input
                  id="cli-path-input"
                  type="text"
                  className="text-input"
                  value={activeCfg.baseUrl || ''}
                  onChange={(e) => updateProviderField('baseUrl', e.target.value)}
                  placeholder={activeCliStatus?.path || `/opt/homebrew/bin/${providerInfo.cliBinary}`}
                />
              </div>
            </div>
          )}

          {providerInfo.needsKey && (
            <div className="form-section">
              <label className="form-label" htmlFor="api-key-input">
                {providerInfo.name} API Key {isLocalOpenAi ? '(Optional for localhost)' : ''}
              </label>
              <input
                id="api-key-input"
                type="password"
                className="text-input"
                value={activeCfg.apiKey}
                onChange={(e) => updateProviderField('apiKey', e.target.value)}
                placeholder={
                  isLocalOpenAi
                    ? 'Leave blank for local LM Studio / mlx_lm server'
                    : `Paste your ${providerInfo.name} API key…`
                }
                autoComplete="off"
              />
              <p className="form-hint">
                Stored locally on your Mac in Application Support (0600 permissions) and sent only to{' '}
                {providerInfo.name}.
              </p>
            </div>
          )}

          {(activeProvider === 'openai' || activeProvider === 'ollama') && (
            <div className="form-section">
              <label className="form-label" htmlFor="base-url-input">
                {activeProvider === 'ollama' ? 'Ollama Host URL' : 'Base URL (OpenAI or Local Server)'}
              </label>
              <input
                id="base-url-input"
                type="text"
                className="text-input"
                value={activeCfg.baseUrl || ''}
                onChange={(e) => updateProviderField('baseUrl', e.target.value)}
                placeholder={
                  activeProvider === 'ollama'
                    ? 'http://localhost:11434'
                    : 'https://api.openai.com/v1 (or http://localhost:1234/v1 for LM Studio)'
                }
              />
            </div>
          )}

          <div className="form-section">
            <div className="form-label-row">
              <label className="form-label" htmlFor="model-input">
                Model {isCli ? '(leave "default" to use your subscription default)' : ''}
              </label>
              {activeProvider === 'ollama' && (
                <button
                  type="button"
                  className="link-btn"
                  onClick={handleRefreshOllama}
                  disabled={loadingOllama}
                >
                  <RefreshCw size={12} className={loadingOllama ? 'spin' : ''} />
                  <span>Detect Installed Models</span>
                </button>
              )}
            </div>
            <input
              id="model-input"
              type="text"
              className="text-input"
              value={activeCfg.model}
              onChange={(e) => updateProviderField('model', e.target.value)}
              placeholder="Enter model identifier"
            />
            <div className="chip-row">
              {suggestedModels.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`chip ${activeCfg.model === m ? 'active' : ''}`}
                  onClick={() => updateProviderField('model', m)}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="test-row">
            <button
              type="button"
              className="pill-btn"
              onClick={handleTestConnection}
              disabled={testState.status === 'testing'}
            >
              {testState.status === 'testing' ? <Loader2 size={13} className="spin" /> : null}
              <span>Test Connection</span>
            </button>
            {testState.status === 'ok' && (
              <span className="test-msg ok">
                <CheckCircle2 size={14} /> {testState.message}
              </span>
            )}
            {testState.status === 'error' && (
              <span className="test-msg err">
                <XCircle size={14} /> {testState.message}
              </span>
            )}
          </div>

          <div className="modal-divider" />

          <div className="prefs-grid">
            <div className="form-section">
              <label className="form-label">Appearance</label>
              <div className="segmented">
                {(['system', 'light', 'dark'] as ThemeMode[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`seg-btn ${draft.theme === t ? 'active' : ''}`}
                    onClick={() => setDraft((prev) => ({ ...prev, theme: t }))}
                  >
                    {t[0].toUpperCase() + t.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-section">
              <label className="form-label">Code Font Size ({draft.fontSize}px)</label>
              <input
                type="range"
                min={11}
                max={18}
                value={draft.fontSize}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, fontSize: Number(e.target.value) }))
                }
              />
            </div>
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={draft.autoTranslateOnOpen}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, autoTranslateOnOpen: e.target.checked }))
              }
            />
            <span>Automatically translate when opening a new .lean file</span>
          </label>
        </div>

        <div className="modal-footer">
          <button type="button" className="pill-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="primary-btn"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
};
