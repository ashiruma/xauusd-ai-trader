# Velarion Brand Identity & Design System Specification

## 1. Brand Essence & Authority

Velarion is an autonomous financial education institution and specialized institutional Forex academy focused exclusively on Spot Gold (XAU/USD) market structure, algorithmic liquidity sweeps, and quantitative risk discipline.

### Brand Archetype
- **Tone**: Rigorous, institutional, sovereign, restrained.
- **Visual Stance**: High-end financial institution with Swiss watchmaker precision and central bank clarity.
- **Iconography**: Zero emojis across all touchpoints (strictly enforced via automated CI checks). Only clean SVG geometric line art and typographic status badges.

---

## 2. Institutional Color Palette

The official Velarion identity is built upon four foundational color pillars:

### Pillar I: Cinnabar Vermilion (Signature Brand Accent)
The vermilion emblem crest is the signature visual mark of Velarion, distinguishing the institution across dark and light canvases. Historically associated with imperial wax seals, Swiss chronometer accents, and high-frequency market focus, vermilion commands attention without sacrificing restraint.

- **Light Mode (Rich Imperial Cinnabar)**: `#E34234` | RGB `(227, 66, 52)`
- **Dark Mode (Luminous Cinnabar)**: `#FF543E` | RGB `(255, 84, 62)`
- **Hover State**: `#F04F40` / `#FF735E`
- **Subtle Fill / Glow**: `rgba(227, 66, 52, 0.08)` to `rgba(255, 90, 67, 0.14)`
- **Border**: `rgba(227, 66, 52, 0.28)` to `rgba(255, 90, 67, 0.40)`
- **Usage**: Brand emblem mark ("V" crest), high-conviction liquidity sweep alerts, active live terminal pulse dots, and signature focus callouts.

### Pillar II: Bullion Gold
Represents the sovereign asset class: Spot Gold (XAU/USD).
- **Core Gold**: `#D4AD58` | RGB `(212, 173, 88)`
- **Champagne / Dark Mode Gold**: `#D8B45E` | RGB `(216, 180, 94)`
- **Subtle Tint**: `rgba(216, 180, 94, 0.12)`
- **Border Accent**: `rgba(212, 160, 60, 0.40)`
- **Usage**: Curriculum stage numbering, analytical metrics, price levels, and institutional accents.

### Pillar III: Forest Emerald
The bedrock of institutional stability, risk governors, and capital preservation.
- **Deep Base**: `#062F25` | `#0B1511`
- **Surface Layer 1**: `#101D17`
- **Surface Layer 2**: `#172820`
- **Accent Green**: `#00A879` | `#145437`
- **Usage**: Dark mode background hierarchy, bullish structural confirmation, and risk clearance status.

### Pillar IV: Warm Ivory
Provides long-form readability, reducing glare and eye strain compared to stark white.
- **Ivory Base**: `#FFFDF7` | `#FDFBF6`
- **Ivory Secondary**: `#F1EBDD` | `#F6F2EA`
- **Surface Card**: `#FFFFFF`
- **Border Subtle**: `#E4DFD3` | `#DCD7CA`
- **Usage**: Primary reading canvas, documentation panels, and curriculum body backgrounds.

---

## 3. Brand Assets & Logos

All brand assets are synchronized across `public/`, `dashboard/static/`, and `dist/`:

| Asset File | Format | Visual Components |
|---|---|---|
| `velarion_brand_dark.png` / `.webp` | PNG / WebP (Transparent) | Vermilion Emblem (`#FF543E`) + Warm Ivory Wordmark (`#FFFDF7`) |
| `velarion_brand_navy.png` / `.webp` | PNG / WebP (Transparent) | Vermilion Emblem (`#E34234`) + Deep Navy Wordmark (`#132647`) |
| `velarion_emblem_dark.png` / `.webp` | PNG / WebP (Transparent) | Standalone Vermilion Emblem for dark backgrounds & app icons |
| `velarion_emblem_navy.png` / `.webp` | PNG / WebP (Transparent) | Standalone Vermilion Emblem for light backgrounds |
| `velarion_brand_vermilion.png` / `.webp` | PNG / WebP (Transparent) | Full Monochromatic Vermilion Brandmark Edition |
| `velarion_emblem_vermilion.png` / `.webp` | PNG / WebP (Transparent) | Pure Vermilion Crest Edition |
| `app/icon.png` & `app/apple-icon.png` | PNG (336x333) | Official Vermilion Crest Favicon & Touch Icon |

---

## 4. CSS Design Tokens

### Light Mode (`:root` in `app/globals.css`)
```css
--brand-vermilion: #E34234;
--brand-vermilion-hover: #F04F40;
--brand-vermilion-glow: rgba(227, 66, 52, 0.25);
--brand-vermilion-subtle: rgba(227, 66, 52, 0.08);
--brand-vermilion-border: rgba(227, 66, 52, 0.28);
--text-vermilion: #C92A14;

--rd-vermilion: #E34234;
--rd-vermilion-hover: #F04F40;
--rd-vermilion-text: #B92E1E;
--rd-vermilion-subtle: rgba(227, 66, 52, 0.08);
--rd-vermilion-border: rgba(227, 66, 52, 0.25);
--rd-badge-vermilion-bg: #FDF1EE;
--rd-badge-vermilion-color: #B92E1E;
--rd-badge-vermilion-border: #F7C2BA;
```

### Dark Mode (`html[data-theme="dark"]` in `app/globals.css`)
```css
--brand-vermilion: #FF5A43;
--brand-vermilion-hover: #FF735E;
--brand-vermilion-glow: rgba(255, 90, 67, 0.30);
--brand-vermilion-subtle: rgba(255, 90, 67, 0.14);
--brand-vermilion-border: rgba(255, 90, 67, 0.40);
--text-vermilion: #FF6B55;

--rd-vermilion: #FF5A43;
--rd-vermilion-hover: #FF735E;
--rd-vermilion-text: #FFA596;
--rd-vermilion-subtle: rgba(255, 90, 67, 0.14);
--rd-vermilion-border: rgba(255, 90, 67, 0.35);
--rd-badge-vermilion-bg: rgba(255, 90, 67, 0.14);
--rd-badge-vermilion-color: #FFA596;
--rd-badge-vermilion-border: rgba(255, 90, 67, 0.35);
```

### Dashboard Tokens (`dashboard/static/index.html`)
```css
--accent-vermilion: #FF543E;
--accent-vermilion-hover: #FF735E;
--accent-vermilion-subtle: rgba(255, 84, 62, 0.12);
--border-vermilion: rgba(255, 84, 62, 0.35);
--text-vermilion: #FF6B55;
```

---

## 5. Utility Classes

```css
.text-vermilion { color: var(--brand-vermilion) !important; }
.bg-vermilion-subtle { background-color: var(--brand-vermilion-subtle) !important; }
.border-vermilion { border-color: var(--brand-vermilion-border) !important; }
.badge-vermilion { ... }
.brand-vermilion-dot { ... }
```
