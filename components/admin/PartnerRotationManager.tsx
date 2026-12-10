'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { PartnerRotationState, PartnerSlot } from '@/lib/partner';
import { PARTNER_UPDATED_EVENT } from '@/components/providers/PartnerProvider';

export default function PartnerRotationManager() {
  const [state, setState] = useState<PartnerRotationState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // Add form state
  const [newCode, setNewCode] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newLink, setNewLink] = useState('');
  const [newCap, setNewCap] = useState('10');
  const [adding, setAdding] = useState(false);

  // Inline cap edits
  const [capDrafts, setCapDrafts] = useState<Record<string, string>>({});

  const broadcastUpdate = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(PARTNER_UPDATED_EVENT));
    }
  };

  const loadState = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/admin/partner-codes', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.state) {
        setState(data.state);
        const drafts: Record<string, string> = {};
        for (const s of data.state.slots as PartnerSlot[]) {
          drafts[s.code] = String(s.maxMembers);
        }
        setCapDrafts(drafts);
      } else {
        setNotice({ type: 'error', text: data.error || 'Failed to load partner rotation queue.' });
      }
    } catch {
      setNotice({ type: 'error', text: 'Network error fetching partner rotation queue.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdding(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/partner-codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add',
          code: newCode.trim(),
          label: newLabel.trim() || undefined,
          link: newLink.trim() || undefined,
          maxMembers: Number(newCap) || 10,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setState(data.state);
        setNewCode('');
        setNewLabel('');
        setNewLink('');
        setNewCap('10');
        setNotice({ type: 'success', text: data.message || 'Partner slot added.' });
        broadcastUpdate();
      } else {
        setNotice({ type: 'error', text: data.error || 'Could not add partner code.' });
      }
    } catch {
      setNotice({ type: 'error', text: 'Network error adding partner code.' });
    } finally {
      setAdding(false);
    }
  };

  const handleAction = async (
    code: string,
    request: { method: 'POST' | 'PATCH' | 'DELETE'; body?: Record<string, unknown> },
  ) => {
    setBusyCode(code);
    setNotice(null);
    try {
      const url =
        request.method === 'DELETE'
          ? `/api/admin/partner-codes?code=${encodeURIComponent(code)}`
          : '/api/admin/partner-codes';
      const res = await fetch(url, {
        method: request.method,
        headers: { 'Content-Type': 'application/json' },
        body: request.body ? JSON.stringify(request.body) : undefined,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setState(data.state);
        const drafts: Record<string, string> = {};
        for (const s of data.state.slots as PartnerSlot[]) {
          drafts[s.code] = String(s.maxMembers);
        }
        setCapDrafts(drafts);
        setNotice({ type: 'success', text: data.message || 'Partner queue updated.' });
        broadcastUpdate();
      } else {
        setNotice({ type: 'error', text: data.error || 'Action failed.' });
      }
    } catch {
      setNotice({ type: 'error', text: 'Network error updating partner queue.' });
    } finally {
      setBusyCode(null);
    }
  };

  const copyActiveLink = async () => {
    if (!state?.activeLink) return;
    try {
      await navigator.clipboard.writeText(state.activeLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const activeSlot = state?.activeSlot;
  const pct = activeSlot
    ? Math.min(100, Math.round((activeSlot.verifiedCount / Math.max(1, activeSlot.maxMembers)) * 100))
    : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {notice && (
        <div
          role="status"
          style={{
            padding: '12px 16px',
            borderRadius: '6px',
            fontSize: '13px',
            backgroundColor:
              notice.type === 'success' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
            border: `1px solid ${
              notice.type === 'success' ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'
            }`,
            color: notice.type === 'success' ? '#34D399' : '#F87171',
          }}
        >
          {notice.text}
        </div>
      )}

      {/* Active Slot Summary Banner */}
      <div
        style={{
          background: 'var(--bg-surface-1, #0B1914)',
          border: '1px solid var(--border-gold, rgba(229, 192, 123, 0.35))',
          borderRadius: '10px',
          padding: '22px 24px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '18px',
          alignItems: 'center',
        }}
      >
        <div>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-gold, #E5C07B)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            ACTIVE SITEWIDE AFFILIATE CODE
          </div>
          <div className="mono-nums" style={{ fontSize: '24px', fontWeight: 800, color: '#F5F2EB', marginTop: '4px' }}>
            {loading ? 'Loading...' : state?.activeCode || 'tohstb0d83'}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary, #A0AEC0)', marginTop: '4px' }}>
            {activeSlot?.label || 'Primary Slot'} &bull; Source: {state?.source || 'default'}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted, #94A3B8)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            CAPACITY BEFORE AUTO-ROTATION
          </div>
          <div className="mono-nums" style={{ fontSize: '20px', fontWeight: 800, color: '#F5F2EB', marginTop: '4px' }}>
            {activeSlot ? `${activeSlot.verifiedCount} / ${activeSlot.maxMembers} verified` : '0 / 10'}
          </div>
          <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.08)', borderRadius: '3px', marginTop: '8px', overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: pct >= 100 ? '#F87171' : 'var(--accent-gold, #E5C07B)' }} />
          </div>
          <div style={{ fontSize: '11.5px', color: state?.allCapped ? '#F87171' : 'var(--text-secondary, #A0AEC0)', marginTop: '6px' }}>
            {state?.allCapped
              ? 'All active slots reached capacity. Add a new slot or raise a cap.'
              : state?.nextSlot
              ? `Next in queue: ${state.nextSlot.code} (${state.nextSlot.verifiedCount}/${state.nextSlot.maxMembers})`
              : 'No standby slot queued after this one.'}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted, #94A3B8)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            LIVE REFERRAL LINK
          </div>
          <code className="mono-nums" style={{ fontSize: '12px', color: 'var(--accent-gold, #E5C07B)', wordBreak: 'break-all' }}>
            {state?.activeLink || 'https://one.justmarkets.link/a/tohstb0d83'}
          </code>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={copyActiveLink}
              style={{
                padding: '7px 14px',
                fontSize: '12px',
                fontWeight: 700,
                borderRadius: '5px',
                border: '1px solid var(--border-gold, rgba(229, 192, 123, 0.35))',
                background: 'rgba(229, 192, 123, 0.14)',
                color: 'var(--accent-gold, #E5C07B)',
                cursor: 'pointer',
              }}
            >
              {copied ? 'Copied Link' : 'Copy Active Link'}
            </button>
            <button
              type="button"
              onClick={() => loadState()}
              style={{
                padding: '7px 14px',
                fontSize: '12px',
                fontWeight: 600,
                borderRadius: '5px',
                border: '1px solid rgba(255, 255, 255, 0.14)',
                background: 'transparent',
                color: '#E2E8F0',
                cursor: 'pointer',
              }}
            >
              Refresh Queue
            </button>
          </div>
        </div>
      </div>

      {/* Queue Table */}
      <div
        style={{
          background: 'var(--bg-surface-1, #0B1914)',
          border: '1px solid var(--border-default, rgba(255, 255, 255, 0.1))',
          borderRadius: '10px',
          padding: '22px 24px',
          overflowX: 'auto',
        }}
      >
        <h2 style={{ fontSize: '17px', fontWeight: 800, color: '#F5F2EB', margin: '0 0 6px' }}>
          Partner Code Rotation Queue
        </h2>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary, #A0AEC0)', margin: '0 0 18px' }}>
          Velarion serves the top non-paused slot until its verified count reaches its member cap (default 10), then automatically promotes the next queued code across all pages while keeping older codes valid for existing members.
        </p>

        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.12)', color: 'var(--text-muted, #94A3B8)', fontSize: '11px', textTransform: 'uppercase' }}>
              <th style={{ padding: '10px 10px' }}>Priority</th>
              <th style={{ padding: '10px 10px' }}>Code &amp; Label</th>
              <th style={{ padding: '10px 10px' }}>Verified / Cap</th>
              <th style={{ padding: '10px 10px' }}>Status</th>
              <th style={{ padding: '10px 10px' }}>Controls</th>
            </tr>
          </thead>
          <tbody>
            {(state?.slots || []).map((slot) => {
              const isBusy = busyCode === slot.code;
              const statusColor =
                slot.status === 'active'
                  ? '#34D399'
                  : slot.status === 'full'
                  ? '#F87171'
                  : slot.status === 'paused'
                  ? '#94A3B8'
                  : '#E5C07B';

              return (
                <tr key={slot.code} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.06)' }}>
                  <td className="mono-nums" style={{ padding: '12px 10px', color: '#F5F2EB', fontWeight: 700 }}>
                    #{slot.priority}
                  </td>
                  <td style={{ padding: '12px 10px' }}>
                    <div className="mono-nums" style={{ fontWeight: 700, color: 'var(--accent-gold, #E5C07B)' }}>
                      {slot.code}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary, #A0AEC0)' }}>{slot.label}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted, #64748B)' }}>{slot.link}</div>
                  </td>
                  <td style={{ padding: '12px 10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        disabled={isBusy || slot.verifiedCount <= 0}
                        onClick={() => handleAction(slot.code, { method: 'POST', body: { action: 'increment', code: slot.code, delta: -1 } })}
                        style={{ padding: '3px 8px', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.16)', background: 'transparent', color: '#E2E8F0', cursor: 'pointer' }}
                      >
                        -1
                      </button>
                      <span className="mono-nums" style={{ fontWeight: 700, color: '#F5F2EB' }}>
                        {slot.verifiedCount}
                      </span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAction(slot.code, { method: 'POST', body: { action: 'increment', code: slot.code, delta: 1 } })}
                        style={{ padding: '3px 8px', borderRadius: '4px', border: '1px solid rgba(229,192,123,0.4)', background: 'rgba(229,192,123,0.12)', color: 'var(--accent-gold, #E5C07B)', cursor: 'pointer' }}
                      >
                        +1
                      </button>
                      <span style={{ color: 'var(--text-muted, #64748B)' }}>/</span>
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        aria-label={`Cap for ${slot.code}`}
                        value={capDrafts[slot.code] ?? String(slot.maxMembers)}
                        onChange={(e) => setCapDrafts((prev) => ({ ...prev, [slot.code]: e.target.value }))}
                        style={{
                          width: '64px',
                          padding: '4px 6px',
                          background: '#06100C',
                          border: '1px solid rgba(255,255,255,0.15)',
                          borderRadius: '4px',
                          color: '#F5F2EB',
                          fontSize: '12px',
                        }}
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleAction(slot.code, {
                            method: 'PATCH',
                            body: { code: slot.code, maxMembers: Number(capDrafts[slot.code] || slot.maxMembers) },
                          })
                        }
                        style={{ padding: '3px 8px', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.16)', background: 'transparent', color: '#CBD5E1', fontSize: '11.5px', cursor: 'pointer' }}
                      >
                        Save Cap
                      </button>
                    </div>
                  </td>
                  <td style={{ padding: '12px 10px' }}>
                    <span
                      className="mono-nums"
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        padding: '3px 8px',
                        borderRadius: '4px',
                        textTransform: 'uppercase',
                        color: statusColor,
                        border: `1px solid ${statusColor}`,
                      }}
                    >
                      {slot.status}
                    </span>
                  </td>
                  <td style={{ padding: '12px 10px' }}>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {slot.priority !== 1 && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleAction(slot.code, { method: 'POST', body: { action: 'promote', code: slot.code } })
                          }
                          style={{
                            padding: '5px 10px',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            borderRadius: '4px',
                            border: '1px solid rgba(229,192,123,0.4)',
                            background: 'rgba(229,192,123,0.12)',
                            color: 'var(--accent-gold, #E5C07B)',
                            cursor: 'pointer',
                          }}
                        >
                          Make Primary
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleAction(slot.code, {
                            method: 'PATCH',
                            body: {
                              code: slot.code,
                              status: slot.status === 'paused' ? 'queued' : 'paused',
                            },
                          })
                        }
                        style={{
                          padding: '5px 10px',
                          fontSize: '11.5px',
                          fontWeight: 600,
                          borderRadius: '4px',
                          border: '1px solid rgba(255,255,255,0.16)',
                          background: 'transparent',
                          color: '#CBD5E1',
                          cursor: 'pointer',
                        }}
                      >
                        {slot.status === 'paused' ? 'Resume' : 'Pause'}
                      </button>
                      {(state?.slots.length || 0) > 1 && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAction(slot.code, { method: 'DELETE' })}
                          style={{
                            padding: '5px 10px',
                            fontSize: '11.5px',
                            fontWeight: 600,
                            borderRadius: '4px',
                            border: '1px solid rgba(239, 68, 68, 0.35)',
                            background: 'rgba(239, 68, 68, 0.1)',
                            color: '#F87171',
                            cursor: 'pointer',
                          }}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Add New Code Form */}
      <form
        onSubmit={handleAddSlot}
        style={{
          background: 'var(--bg-surface-1, #0B1914)',
          border: '1px solid var(--border-default, rgba(255, 255, 255, 0.1))',
          borderRadius: '10px',
          padding: '22px 24px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '14px',
          alignItems: 'end',
        }}
      >
        <div>
          <label htmlFor="new-partner-code" style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#CBD5E1', marginBottom: '6px' }}>
            New JustMarkets Code *
          </label>
          <input
            id="new-partner-code"
            type="text"
            required
            placeholder="e.g. abc123xyz9"
            value={newCode}
            onChange={(e) => setNewCode(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px',
              background: '#06100C',
              border: '1px solid rgba(255,255,255,0.16)',
              borderRadius: '6px',
              color: '#F5F2EB',
              fontSize: '13px',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div>
          <label htmlFor="new-partner-label" style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#CBD5E1', marginBottom: '6px' }}>
            Slot Label
          </label>
          <input
            id="new-partner-label"
            type="text"
            placeholder="e.g. Cohort 03"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px',
              background: '#06100C',
              border: '1px solid rgba(255,255,255,0.16)',
              borderRadius: '6px',
              color: '#F5F2EB',
              fontSize: '13px',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div>
          <label htmlFor="new-partner-link" style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#CBD5E1', marginBottom: '6px' }}>
            Referral URL (optional)
          </label>
          <input
            id="new-partner-link"
            type="url"
            placeholder="Auto: https://one.justmarkets.link/a/<code>"
            value={newLink}
            onChange={(e) => setNewLink(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px',
              background: '#06100C',
              border: '1px solid rgba(255,255,255,0.16)',
              borderRadius: '6px',
              color: '#F5F2EB',
              fontSize: '13px',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div>
          <label htmlFor="new-partner-cap" style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#CBD5E1', marginBottom: '6px' }}>
            Member Cap
          </label>
          <input
            id="new-partner-cap"
            type="number"
            min={1}
            max={1000}
            value={newCap}
            onChange={(e) => setNewCap(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px',
              background: '#06100C',
              border: '1px solid rgba(255,255,255,0.16)',
              borderRadius: '6px',
              color: '#F5F2EB',
              fontSize: '13px',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <button
          type="submit"
          disabled={adding}
          style={{
            padding: '10px 18px',
            background: 'var(--accent-gold, #E5C07B)',
            color: '#06100C',
            fontWeight: 800,
            fontSize: '13px',
            borderRadius: '6px',
            border: 'none',
            cursor: adding ? 'not-allowed' : 'pointer',
          }}
        >
          {adding ? 'Adding...' : 'Add Code to Queue'}
        </button>
      </form>
    </div>
  );
}
