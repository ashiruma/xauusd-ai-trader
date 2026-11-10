'use client';
import React from 'react';
import Link from 'next/link';
interface AuthModalProps { isOpen: boolean; onClose: () => void; onSuccess?: () => void; initialCallbackUrl?: string }
export default function AuthModal({ isOpen, onClose }: AuthModalProps) {
  if (!isOpen) return null;
  return <div className="modal-overlay"><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="connection-heading">
    <h2 id="connection-heading">Account Sign-In</h2>
    <p>Use your JustMarkets-associated email and your Velarion password to access your member dashboard and trading blotter. Non-custodial infrastructure: never enter broker passwords.</p>
    <Link href="/login">Sign-in options</Link> <button onClick={onClose}>Close</button>
  </section></div>;
}
