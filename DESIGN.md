# DESIGN.md — Personal OS (Apple Spatial Dark)
**Project Code:** `nexus-os` / `chemicvll`  
**User:** Ferrel (`chemicv11`)  
**Design Paradigm:** Dark-First Apple Spatial Bento (macOS Sequoia & iOS Liquid-Glass Inspired)

---

## 1. Design Direction & Philosophy

Personal OS menggabungkan estetika native Apple OS (*macOS Sequoia / iOS / Apple Wallet & Fitness*) dengan efisiensi workstation developer:
- **Pendekatan:** *Dark-First Apple Spatial Bento Architecture* dengan *Frosted Glass Depth*.
- **Karakter:** Tenang, presisi, berdimensi, dan taktil. Mengutamakan kanvas Space Black (`#09090B`) dengan pancaran atmosfer halus, kartu kaca buram (*frosted glass*) bertepi kilau atas 1px (*specular top rim*), aksen Signature International Orange (`#FF6B00` / `#FF7A1A`, terinspirasi *Apple Watch Ultra Dark*), serta aksen Titanium Silver (`#F5F5F7`) untuk aksi utama.
- **Hierarki:** Grid Bento asimetris 12-kolom di desktop, widget dengan visualisasi data unik (Activity Ring, Funnel Bars, Focus-Dimmed Cashflow), dan iOS Liquid-Glass Dock di mobile PWA.

---

## 2. Color System Tokens

### Canvas & Surface Foundations
- **Base App Canvas:** Dark Default `#09090B` (Space Black) | Light Mode `#F5F5F7` (Frosted Silver)
- **Card & Container Surface:** Dark `#161619` / Glass `rgba(24, 24, 28, 0.72)` | Light `#FFFFFF` / Glass `rgba(255, 255, 255, 0.82)`
- **Subtle Low Surface:** Dark `#0F0F12` | Light `#F2F2F7`
- **Muted Inset Surface:** Dark `#1C1C20` | Light `#EBEBF0`
- **Hairline Border & Dividers:** Dark `#2C2C30` (`rgba(255,255,255,0.08)`) | Light `#DEDEE4` (`rgba(0,0,0,0.06)`)

### Brand & Accents
- **Primary Accent:** Dark `#FF6B00` / `#FF7A1A` (International Orange) | Light `#CC5200` / `#FF6B00`
- **Secondary / Tertiary Accent:** Dark `#5E5CE6` (Apple System Indigo) | Light `#5856D6`
- **Monochrome Primary Pill:** Dark `#F5F5F7` (Titanium Silver ink on `#0C0C0E`) | Light `#1D1D1F`
- **Semantic Status Matrix (Apple HIG):**
  - Success (Positive metric / Cashflow Income): Dark `#30D158` / `#0C341C` | Light `#248A3D` / `#E8F8ED`
  - Warning (Alert / Assessment): Dark `#FFD60A` / `#402E08` | Light `#B26A00` / `#FFF6E5`
  - Danger (Negative metric / Bill): Dark `#FF453A` / `#441212` | Light `#D70015` / `#FFEBEC`

### Text & Content Hierarchy
- **Primary Text:** Dark `#F5F5F7` | Light `#1D1D1F`
- **Secondary / Supporting Text:** Dark `#98989D` | Light `#6E6E73`

---

## 3. Typography (Apple System Stack / Inter + JetBrains Mono)

- **Font Utama:** `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", var(--font-inter), Inter, system-ui, sans-serif` (native SF Pro di macOS/iOS, `Inter` untuk paritas optik di Windows/Android).
- **Font Monospace (Metrics, Kode, Tanggal & Port):** `var(--font-mono), "JetBrains Mono", "SF Mono", ui-monospace, Menlo, monospace`
- **Numerics:** Wajib `font-variant-numeric: tabular-nums` pada saldo, tanggal, badge hitungan, dan metrik uang.

---

## 4. Shapes, Glass Materiality & Elevation

- **Bento Modules:** `rounded-2xl` hingga `rounded-3xl` (20px–24px) dengan `.apple-glass` (`backdrop-filter: blur(24px) saturate(160%)` + specular top-edge highlight `inset 0 1px 0 rgba(255,255,255,0.09)`).
- **Recessed Widget Tiles:** `.apple-surface-inset` (`rounded-2xl`).
- **Interactive Buttons & Badges:** Full pill-shapes (`rounded-full`).
- **Ambient Glow:** `.apple-ambient-bg` di bagian atas kanvas memberi pantulan warna lembut untuk material kaca.

---

## 5. Master Layout Architecture

### Desktop Layout (Laptop / 1280px+):
1. **macOS Vibrancy Left Sidebar (`w-[64px] lg:w-[240px]`):**
   - Active indicator dengan `framer-motion` `layoutId` glass pill.
   - Live counter badges untuk Tasks, Interviews, Dropzone, dan Dev Control.
2. **Translucent Sticky Header (`h-16`):**
   - Spotlight search bar capsule (`⌘K`), Titanium `Quick Add (Q)` pill, whisper-quiet toolbar controls (Cloud Sync, Theme Toggle, Notifications, Profile).
3. **12-Column Asymmetric Bento Cockpit:**
   - Baris 1 (7:5): Unified Apple Wallet + Safe-to-Spend Hero di kiri, Today's Agenda di kanan (*above the fold*).
   - Baris 2 (4 kolom): Daily Tasks (SVG Activity Ring), Career Pipeline (3-stage funnel bar), Dropzone (live preview), Dev Ports (macOS status LED).
   - Baris 3: Recent Drops Handoff Strip (bila ada item).
   - Baris 4 (7:5): Interactive Cashflow Capsule Chart (focus dimming) + Weekly Pulse (SVG Radial Score Ring).

### Mobile Layout (PWA):
1. Top bar ringkas dengan menu drawer swipeable & Spotlight trigger.
2. 2-column Bento widget grid & single-column stacked Hero/Agenda.
3. Floating iOS Liquid-Glass Dock (`MobileNav`) dengan spring active pill dan `More Modules` popover.
