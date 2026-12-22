'use client';

import React, { useEffect, useState } from 'react';
import { buildJustMarketsIbTransferTemplate } from '@/lib/ea-connection';
import styles from './connection.module.css';

function CopyIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function useCopyField() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 2000);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  return { copiedKey, copy };
}

interface IbTransferModalProps {
  open: boolean;
  onClose: () => void;
  partnerCode: string;
}

export function IbTransferModal({ open, onClose, partnerCode }: IbTransferModalProps) {
  const { copiedKey, copy } = useCopyField();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const template = buildJustMarketsIbTransferTemplate(partnerCode);

  return (
    <div
      className={styles.modalBackdrop}
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={styles.modalDialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ib-transfer-modal-title"
      >
        <div className={styles.modalHeader}>
          <div>
            <h3 id="ib-transfer-modal-title" className={styles.modalTitle}>
              Already Registered? Not Under Our Link
            </h3>
            <p className={styles.modalSubtitle}>
              If you already hold a JustMarkets account, request a partner transfer under our IB network first. Once JustMarkets confirms the transfer, we activate your 100% free Velarion access.
            </p>
          </div>
          <button type="button" className={styles.modalCloseBtn} onClick={onClose} aria-label="Close modal">
            <CloseIcon />
          </button>
        </div>

        <div className={styles.templateSectionLabel}>Use the email template below:</div>

        <div className={styles.templateField}>
          <div>
            <span className={styles.templateFieldLabel}>TO</span>
            <p className={styles.templateFieldValue}>{template.to}</p>
          </div>
          <button
            type="button"
            className={`${styles.copyBtn} ${copiedKey === 'to' ? styles.copyBtnCopied : ''}`}
            onClick={() => copy('to', template.to)}
          >
            {copiedKey === 'to' ? <CheckIcon /> : <CopyIcon />}
            <span>{copiedKey === 'to' ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <div className={styles.templateField}>
          <div>
            <span className={styles.templateFieldLabel}>SUBJECT</span>
            <p className={styles.templateFieldValue}>{template.subject}</p>
          </div>
          <button
            type="button"
            className={`${styles.copyBtn} ${copiedKey === 'subject' ? styles.copyBtnCopied : ''}`}
            onClick={() => copy('subject', template.subject)}
          >
            {copiedKey === 'subject' ? <CheckIcon /> : <CopyIcon />}
            <span>{copiedKey === 'subject' ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <div className={styles.templateField}>
          <div style={{ flex: 1 }}>
            <span className={styles.templateFieldLabel}>BODY</span>
            <pre className={styles.templateFieldValue}>{template.body}</pre>
          </div>
          <button
            type="button"
            className={`${styles.copyBtn} ${copiedKey === 'body' ? styles.copyBtnCopied : ''}`}
            onClick={() => copy('body', template.body)}
          >
            {copiedKey === 'body' ? <CheckIcon /> : <CopyIcon />}
            <span>{copiedKey === 'body' ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <p className={styles.modalFootnote}>
          Please wait for JustMarkets IB transfer confirmation before submitting your MT5 Account ID for Free Access activation. Never share broker passwords in your email.
        </p>

        <button type="button" className={`${styles.tierCtaBtn} ${styles.ctaOutline}`} onClick={onClose}>
          Return to Connection Steps
        </button>
      </div>
    </div>
  );
}
