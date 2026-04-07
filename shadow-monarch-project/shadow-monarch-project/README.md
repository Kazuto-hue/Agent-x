# Shadow Monarch System — Interactive Web Project

A multi-page interactive dashboard built from three Stitch designs:
**Aether Terminal** (login) + **Shadow Monarch System** (dashboard) + **Sovereign Finance Interface** (finance).

---

## 📁 Folder & File Structure

```
shadow-monarch-project/
│
├── index.html                  ← Boot/splash screen (entry point)
│
├── css/
│   └── globals.css             ← Shared design system (CSS vars, components, animations)
│
├── js/
│   └── main.js                 ← Shared JS (stat bar animation, counters, sidebar toggle)
│
└── pages/
    ├── login.html              ← Aether Terminal authentication screen
    ├── dashboard.html          ← Shadow Monarch System character dashboard
    └── finance.html            ← Sovereign Finance Interface treasury/quests
```

---

## 🚀 How to Run

Just open `index.html` in any modern browser — no build step, no npm install required.

**Page flow:**
1. `index.html` — Boot screen with loading animation
2. → `pages/login.html` — Auth screen (enter any credentials to proceed)
3. → `pages/dashboard.html` — Character stats, skills, attributes, EXP
4. → `pages/finance.html` — Treasury, spending limits, quests, diagnostics

---

## 🐛 Errors Fixed from Original Stitch Designs

| File | Issue | Fix |
|------|-------|-----|
| `Dashboard.tsx` | Used `@/src/lib/utils` path alias that wouldn't resolve in browser | Removed, inlined `cn()` logic |
| `Dashboard.tsx` | External Wikia image blocked by CORS / CSP | Replaced with CSS SVG placeholder glyphs |
| `Sidebar.tsx` | Same image CORS issue | Same fix |
| `sovereign-finance/App.tsx` | `motion/react` (Framer Motion v11) API not available in plain HTML | Replaced with CSS transitions/animations |
| `sovereign-finance/App.tsx` | `whileHover={{ brightness: 1.1 }}` — invalid Framer prop | Removed, used CSS `filter: brightness()` |
| `QuestCard.tsx` | Dynamic class mangling (`colorClass.replace(...)`) produced invalid Tailwind classes | Rewrote with explicit data-driven classes |
| `Diagnostics.tsx` | Same dynamic class issue | Fixed with explicit color classes |
| `sovereign-finance/index.css` | `--color-primary-container` / `--color-on-primary-container` never defined, causing white text on white bg | Defined or replaced with correct vars |
| All files | `@import "tailwindcss"` required build pipeline | Converted to vanilla CSS with the same design tokens |
| `Sidebar.tsx` (finance) | `shadow-[10px_0_30px_rgba(2,11,0.5)]` — malformed rgba (only 3 values) | Fixed to `rgba(2,11,26,0.5)` |

---

## 🎨 Design System Tokens

```css
--primary:      #73e7ff   /* Cyan glow */
--primary-dim:  #11D2EF   /* Deeper cyan */
--secondary:    #929bfa   /* Purple accent */
--tertiary:     #f97af9   /* Pink accent */
--void:         #02020B   /* Deep space black */
--panel:        #0d0d1a   /* Panel background */
--surface:      #1e1e2f   /* Elevated surface */

--font-display: 'Rajdhani'
--font-body:    'Space Grotesk'
--font-mono:    'JetBrains Mono'
```
