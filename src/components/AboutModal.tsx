import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Heart, Scale, X } from 'lucide-react';
import { PROJECT_META } from '../lib/projectMeta';
import { openExternalUrl } from '../lib/bridge';

interface AboutModalProps {
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ onClose }) => {
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null);

  const handleCopy = (addr: string) => {
    navigator.clipboard?.writeText(addr);
    setCopiedAddr(addr);
    setTimeout(() => setCopiedAddr((c) => (c === addr ? null : c)), 1800);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <h2>About {PROJECT_META.name}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div className="about-hero">
            <div className="about-badge">⊢</div>
            <div>
              <div className="about-title">
                {PROJECT_META.name} <span className="pane-meta">v{PROJECT_META.version}</span>
              </div>
              <div className="about-sub">
                Native macOS Lean 4 reader, syntax tutor, and proof verifier.
              </div>
              <div className="about-meta-row">
                <span>Created by <strong>{PROJECT_META.author}</strong></span>
                <span>·</span>
                <span className="about-license-pill">
                  <Scale size={11} />
                  {PROJECT_META.license}
                </span>
              </div>
            </div>
          </div>

          <div className="about-links-row">
            <button
              type="button"
              className="pill-btn"
              onClick={() => openExternalUrl(PROJECT_META.repoUrl)}
            >
              <ExternalLink size={13} />
              <span>GitHub Repository</span>
            </button>
            <button
              type="button"
              className="pill-btn"
              onClick={() => openExternalUrl(PROJECT_META.licenseUrl)}
            >
              <Scale size={13} />
              <span>Apache-2.0 License</span>
            </button>
          </div>

          <div className="modal-divider" />

          <div className="support-box">
            <div className="support-head">
              <Heart size={14} className="support-heart" />
              <strong>Support Maintenance</strong>
            </div>
            <p className="form-hint">
              {PROJECT_META.name} is open source under the Apache-2.0 license. Voluntary
              contributions help fund ongoing Lean 4 / Mathlib compatibility updates and signed
              macOS releases.
            </p>

            {PROJECT_META.cryptoWallets.length > 0 ? (
              <div className="wallet-list">
                {PROJECT_META.cryptoWallets.map((w) => (
                  <div key={w.address} className="wallet-row">
                    <div className="wallet-info">
                      <div className="wallet-label">
                        <strong>{w.label}</strong>
                        <span className="wallet-nets">{w.networks}</span>
                      </div>
                      <code className="wallet-addr">{w.address}</code>
                    </div>
                    <button
                      type="button"
                      className="pill-btn"
                      onClick={() => handleCopy(w.address)}
                      title="Copy public receiving address"
                    >
                      {copiedAddr === w.address ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedAddr === w.address ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="form-hint">
                See the GitHub repository for sponsorship and crypto contribution addresses.
              </p>
            )}
          </div>

          <div className="about-copyright">{PROJECT_META.copyright}</div>
        </div>

        <div className="modal-footer">
          <button type="button" className="primary-btn" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
