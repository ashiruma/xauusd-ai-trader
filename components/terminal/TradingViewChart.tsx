'use client';

import React, { useEffect, useRef, useState, memo } from 'react';

export interface TradingViewChartProps {
  symbol?: string;
  defaultSymbol?: string;
  interval?: string;
  theme?: 'dark' | 'light';
  height?: number | string;
  className?: string;
  showToolbar?: boolean;
  onSymbolChange?: (symbol: string) => void;
}

function TradingViewChartComponent({
  symbol,
  defaultSymbol = 'OANDA:XAUUSD',
  interval = '15',
  theme = 'dark',
  height = '100%',
  className = '',
  showToolbar = false,
  onSymbolChange,
}: TradingViewChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeSymbol = symbol || defaultSymbol;
  const [internalSymbol, setInternalSymbol] = useState<string>(activeSymbol);

  const currentSymbol = symbol || internalSymbol;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    container.innerHTML = '';

    const timerId = window.setTimeout(() => {
      if (cancelled || !container.isConnected) return;

      const widgetWrapper = document.createElement('div');
      widgetWrapper.className = 'tradingview-widget-container__widget';
      widgetWrapper.style.height = typeof height === 'number' ? `${height}px` : height;
      widgetWrapper.style.width = '100%';
      container.appendChild(widgetWrapper);

      const script = document.createElement('script');
      script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
      script.type = 'text/javascript';
      script.async = true;
      script.innerHTML = JSON.stringify({
        autosize: true,
        symbol: currentSymbol,
        interval: interval,
        timezone: 'Etc/UTC',
        theme: theme === 'light' ? 'light' : 'dark',
        style: '1',
        locale: 'en',
        enable_publishing: false,
        allow_symbol_change: true,
        calendar: false,
        support_host: 'https://www.tradingview.com',
        backgroundColor: theme === 'light' ? '#FDFBF6' : '#0B1511',
        gridColor: theme === 'light' ? 'rgba(229, 222, 201, 0.65)' : 'rgba(42, 64, 53, 0.38)',
        hide_top_toolbar: false,
        hide_legend: false,
        save_image: false,
        show_popup_button: false,
        studies: [
          'STD;EMA',
          'STD;MACD',
          'STD;RSI'
        ],
        toolbar_bg: theme === 'light' ? '#F6F2EA' : '#0B1511',
        withdateranges: true,
        hide_side_toolbar: false,
        details: true,
        hotlist: false
      });

      container.appendChild(script);
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (container) {
        container.innerHTML = '';
      }
    };
  }, [currentSymbol, interval, theme, height]);

  const handleQuickSymbolSelect = (sym: string) => {
    setInternalSymbol(sym);
    if (onSymbolChange) {
      onSymbolChange(sym);
    }
  };

  const containerHeightStyle = typeof height === 'number' ? `${height}px` : height;

  return (
    <div
      className={className}
      style={{
        background: theme === 'light' ? '#FFFFFF' : '#090D16',
        borderRadius: 'var(--radius-lg, 12px)',
        border: '1px solid var(--border-default, #1E293B)',
        overflow: 'hidden',
        boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
        height: containerHeightStyle,
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
      }}
    >
      {showToolbar && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '10px 16px',
            background: theme === 'light' ? 'rgba(241, 245, 249, 0.9)' : 'rgba(15, 23, 42, 0.7)',
            borderBottom: '1px solid var(--border-default, #1E293B)',
            flexWrap: 'wrap',
            gap: '10px',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--accent-gold, #F59E0B)', letterSpacing: '0.5px' }}>
              TRADINGVIEW TERMINAL
            </span>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary, #94A3B8)' }}>
              Real-Time Spot Gold / {currentSymbol}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {[
              { label: 'OANDA XAUUSD', val: 'OANDA:XAUUSD' },
              { label: 'FX GOLD', val: 'FX:XAUUSD' },
              { label: 'CAPITALCOM', val: 'CAPITALCOM:GOLD' },
            ].map((item) => (
              <button
                key={item.val}
                type="button"
                onClick={() => handleQuickSymbolSelect(item.val)}
                style={{
                  padding: '4px 8px',
                  fontSize: '10.5px',
                  fontWeight: 600,
                  borderRadius: '4px',
                  border: currentSymbol === item.val ? '1px solid var(--accent-gold, #F59E0B)' : '1px solid var(--border-subtle, #334155)',
                  background: currentSymbol === item.val ? 'rgba(245, 158, 11, 0.15)' : 'transparent',
                  color: currentSymbol === item.val ? 'var(--accent-gold, #F59E0B)' : 'var(--text-muted, #64748B)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* TradingView Advanced Real-Time Chart Container */}
      <div
        ref={containerRef}
        className="tradingview-widget-container"
        style={{
          flex: 1,
          width: '100%',
          height: '100%',
          minHeight: '350px',
          background: theme === 'light' ? '#FFFFFF' : '#090D16',
        }}
      />
    </div>
  );
}

export const TradingViewChart = memo(TradingViewChartComponent);
export default TradingViewChart;
