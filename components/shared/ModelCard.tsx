'use client';

import React from 'react';
import { DocumentedModel } from '@/lib/site-data';
import { renderWithGlossaryTooltips } from './GlossaryTerm';

interface ModelCardProps {
  model: DocumentedModel;
  variant?: 'grid' | 'horizontal';
  enableGlossaryTooltips?: boolean;
}

export default function ModelCard({
  model,
  variant = 'grid',
  enableGlossaryTooltips = false,
}: ModelCardProps) {
  const renderText = (text: string, field: string) =>
    enableGlossaryTooltips
      ? renderWithGlossaryTooltips(text, `${model.index}-${field}`)
      : text;

  if (variant === 'horizontal') {
    return (
      <article
        style={{
          background: 'var(--rd-bg-card)',
          border: '1px solid var(--rd-border)',
          borderRadius: 'var(--rd-radius)',
          display: 'grid',
          gridTemplateColumns: '1fr 1.15fr',
          overflow: 'hidden',
        }}
        className="rd-model-card-horizontal"
      >
        {/* Left Pane */}
        <div
          style={{
            padding: '28px 30px',
            borderRight: '1px solid var(--rd-border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
              <span
                style={{
                  background: '#0A1410',
                  color: 'var(--rd-gold)',
                  fontSize: '9.5px',
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  padding: '4px 9px',
                  borderRadius: '3px',
                }}
              >
                {model.tag}
              </span>
              <span
                style={{
                  fontSize: '9.5px',
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: 'var(--rd-text-muted)',
                }}
              >
                ANALYTICAL MODEL
              </span>
            </div>

            <h3
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize: '21px',
                fontWeight: 500,
                color: 'var(--rd-text)',
                margin: '0 0 12px',
                lineHeight: 1.25,
              }}
            >
              {model.title}
            </h3>

            <p
              style={{
                fontSize: '13px',
                lineHeight: 1.65,
                color: 'var(--rd-text-secondary)',
                margin: '0 0 22px',
              }}
            >
              {renderText(model.description, 'desc')}
            </p>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: '8px',
              fontSize: '9.5px',
              fontWeight: 700,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: 'var(--rd-text-muted)',
            }}
          >
            <span>MODEL INDEX</span>
            <span
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize: '15px',
                color: 'var(--rd-gold-text)',
                fontWeight: 600,
              }}
            >
              {model.index}
            </span>
          </div>
        </div>

        {/* Right Pane */}
        <div
          style={{
            padding: '24px 30px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <div style={{ paddingBottom: '14px', borderBottom: '1px solid var(--rd-border-subtle)' }}>
            <div
              style={{
                fontSize: '9px',
                fontWeight: 700,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                color: 'var(--rd-text-muted)',
                marginBottom: '4px',
              }}
            >
              MARKET CONDITIONS
            </div>
            <div style={{ fontSize: '12.5px', color: 'var(--rd-text-secondary)', lineHeight: 1.55 }}>
              {renderText(model.marketConditions, 'cond')}
            </div>
          </div>

          <div style={{ padding: '14px 0', borderBottom: '1px solid var(--rd-border-subtle)' }}>
            <div
              style={{
                fontSize: '9px',
                fontWeight: 700,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                color: 'var(--rd-text-muted)',
                marginBottom: '4px',
              }}
            >
              CORE CONCEPTS
            </div>
            <div style={{ fontSize: '12.5px', color: 'var(--rd-text)', fontWeight: 500, lineHeight: 1.55 }}>
              {renderText(model.coreConcepts, 'conc')}
            </div>
          </div>

          <div style={{ paddingTop: '14px' }}>
            <div
              style={{
                fontSize: '9px',
                fontWeight: 700,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                color: 'var(--rd-text-muted)',
                marginBottom: '4px',
              }}
            >
              RISK FACTORS
            </div>
            <div style={{ fontSize: '12.5px', color: 'var(--rd-text-secondary)', lineHeight: 1.55 }}>
              {renderText(model.riskFactors, 'risk')}
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      style={{
        background: 'var(--rd-bg-card)',
        border: '1px solid var(--rd-border)',
        borderRadius: 'var(--rd-radius)',
        padding: '28px 26px',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '14px',
        }}
      >
        <span
          style={{
            fontSize: '10px',
            fontWeight: 700,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: 'var(--rd-gold-text)',
          }}
        >
          {model.tag}
        </span>
        <span
          style={{
            fontSize: '9px',
            fontWeight: 700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            padding: '3px 8px',
            border: '1px solid var(--rd-border)',
            borderRadius: '3px',
            color: 'var(--rd-text-muted)',
            background: 'var(--rd-bg)',
          }}
        >
          ANALYTICAL MODEL
        </span>
      </div>

      <h3
        style={{
          fontFamily: 'var(--font-serif)',
          fontSize: '20px',
          fontWeight: 500,
          color: 'var(--rd-text)',
          margin: '0 0 10px',
        }}
      >
        {model.title}
      </h3>

      <p
        style={{
          fontSize: '13px',
          lineHeight: 1.65,
          color: 'var(--rd-text-secondary)',
          margin: '0 0 20px',
        }}
      >
        {model.description}
      </p>

      <div
        style={{
          background: 'var(--rd-bg)',
          border: '1px solid var(--rd-border-subtle)',
          borderRadius: 'var(--rd-radius-sm)',
          padding: '14px 16px',
          marginTop: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '118px 1fr',
            gap: '12px',
            paddingBottom: '10px',
            borderBottom: '1px solid var(--rd-border-subtle)',
            fontSize: '11.5px',
          }}
        >
          <span
            style={{
              fontSize: '9px',
              fontWeight: 700,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: 'var(--rd-text-muted)',
              paddingTop: '2px',
            }}
          >
            MARKET CONDITIONS
          </span>
          <span style={{ color: 'var(--rd-text-secondary)', lineHeight: 1.5 }}>
            {model.marketConditions}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '118px 1fr',
            gap: '12px',
            paddingBottom: '10px',
            borderBottom: '1px solid var(--rd-border-subtle)',
            fontSize: '11.5px',
          }}
        >
          <span
            style={{
              fontSize: '9px',
              fontWeight: 700,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: 'var(--rd-text-muted)',
              paddingTop: '2px',
            }}
          >
            CORE CONCEPTS
          </span>
          <span style={{ color: 'var(--rd-text)', fontWeight: 500, lineHeight: 1.5 }}>
            {model.coreConcepts}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '118px 1fr',
            gap: '12px',
            fontSize: '11.5px',
          }}
        >
          <span
            style={{
              fontSize: '9px',
              fontWeight: 700,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: 'var(--rd-text-muted)',
              paddingTop: '2px',
            }}
          >
            RISK FACTORS
          </span>
          <span style={{ color: 'var(--rd-text-secondary)', lineHeight: 1.5 }}>
            {model.riskFactors}
          </span>
        </div>
      </div>
    </article>
  );
}
