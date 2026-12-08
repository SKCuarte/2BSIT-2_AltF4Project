# Design System and Visual Foundation

## Source reviewed

The current approved stylesheet was checked at `Design System and visual foundation for the Hope, Inc/style.css`. The copied Sprint 4 prototypes use the same light-theme foundation; their source CSS was preserved without production code changes. Older mockups were consulted for continuity only.

## Verified tokens

| Purpose | Current token/value |
|---|---|
| Page background | `--bg: #fbfcfd` |
| Surface | `--surface: #ffffff` |
| Soft surface | `--soft: #f1f6f8` |
| Primary text | `--text: #10222e` |
| Secondary text | `--muted: #5d7080` |
| Border | `--border: #e1e8ed` |
| Accent | `--accent: #0e5a6b` |
| Dark accent | `--accent-dark: #0a4653` |
| Light accent | `--accent-light: #d9ecf0` |
| Highlight | `--sun: #f2a541` |
| Danger | `--danger: #c0392b` |
| Success | `--color-success: #18794e` |
| Warning | `--color-warning: #8a5200` |
| Sidebar | `--sidebar: #0f2430` |
| Typography | `"Avenir Next", "Segoe UI", system-ui, sans-serif` |
| Standard control height | `--control-height: 42px` |
| Radius family | 6, 10, 14, 18 px, plus pill token |

The stylesheet also defines dark theme values. Sprint 4 source screens use the light theme; UIX-04 does not add a theme toggle or introduce new design tokens.

## Layout and component conventions

The standard shell uses a dark left sidebar, top context bar, white surface cards, subtle borders, the Hope teal accent, and warm highlight for emphasis. Forms use labeled controls and visible focus treatments. Tables align numeric values, expose field labels on mobile, and retain explicit text for warnings and statuses. Permission and unresolved states use both text and color.

The source styles use 240 px desktop navigation and responsive transitions around 1120/860/680 px for Sales and Payment, and 1100/760/420 px for Reports. These are the existing module breakpoints, not new system-wide tokens. At smaller widths the navigation becomes horizontal, fields stack, tables become labeled cards or scroll, and buttons remain available.

## Reference screenshots

The fresh UIX-04 captures use 1440 × 900, 768 × 1024, and 390 × 844 viewports. The viewport references do not change the source layouts or business rules.
