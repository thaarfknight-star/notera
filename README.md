# Notera — Capture • Organize • Create

A fast, lightweight, 100% offline-first lecture notes desktop app built with **Rust + Tauri v2 + plain HTML/CSS/ES Modules + SQLite (WAL + FTS5)**.

## Phase 1 Included
- Custom frameless window with zero white flash (`backgroundColor` configured).
- Faithful Notera Brand System palette (`#17243A`, `#4169E1`, `#24A89A`, `#F5F7FB`) in Light & Dark themes.
- Full Persian (`Vazirmatn`, RTL, Jalali calendar, per-paragraph BiDi) and English UI.
- Hierarchical `Notebooks > Sections > Pages` tree with drag-and-drop reordering and optimistic autosave.
- SQLite `rusqlite` (bundled) with WAL mode, versioned schema migrations, and background FTS5 indexing.
- Command Palette (`Ctrl+K`), bilingual What's New screen, Tauri v2 updater plugin, and Nexora-style branch/PR GitHub Actions CI.

## Windows Commands
```powershell
# 1. Install prerequisites (Node.js 20+, Rustup + MSVC Build Tools, WebView2)
npm install

# 2. Run in development mode
npm run dev

# 3. Build release NSIS installer
npm run build
```
