
/*
====================================================
BXS NETWORK
GOVERNANCE UI STYLES
Version: 4.2.0
====================================================

Features:
- Responsive governance dashboard
- Dark theme with CSS variables
- RTL and LTR support
- Accessibility improvements
- Responsive tables
- Form and button states
- Reduced motion support
- Improved mobile layout

Compatibility:
- Preserves V3.0.0 class names
====================================================
*/

/*=====================================
ROOT VARIABLES
=====================================*/

:root {

    color-scheme: dark;

    --bg: #070b12;

    --panel: #0f1624;

    --panel2: #151f33;

    --panel3: #1b2940;

    --line: #1d2a43;

    --primary: #00d4ff;

    --primary-soft: rgba(0, 212, 255, .15);

    --success: #22c55e;

    --warning: #f59e0b;

    --danger: #ef4444;

    --text: #ffffff;

    --text-muted: #94a3b8;

    --text-subtle: #64748b;

    --radius: 18px;

    --radius-sm: 12px;

    --radius-lg: 24px;

    --shadow:
        0 10px 35px rgba(0, 0, 0, .35);

    --shadow-soft:
        0 4px 16px rgba(0, 0, 0, .2);

    --focus-ring:
        0 0 0 3px rgba(0, 212, 255, .35);

    --transition:
        180ms ease;

    --content-width: 1500px;

    --header-height: 76px;

}

/*=====================================
RESET
=====================================*/

*,
*::before,
*::after {

    margin: 0;

    padding: 0;

    box-sizing: border-box;

}

html {

    scroll-behavior: smooth;

    scroll-padding-top: calc(
        var(--header-height) + 20px
    );

}

body {

    min-height: 100vh;

    background: var(--bg);

    color: var(--text);

    font-family:
        Inter,
        "Segoe UI",
        Arial,
        sans-serif;

    line-height: 1.6;

    -webkit-font-smoothing: antialiased;

    text-rendering: optimizeLegibility;

}

button,
input,
select,
textarea {

    font: inherit;

}

button {

    cursor: pointer;

}

button:disabled,
input:disabled,
select:disabled,
textarea:disabled {

    cursor: not-allowed;

    opacity: .55;

}

img,
svg,
video {

    max-width: 100%;

}

a {

    color: inherit;

}

::selection {

    background: var(--primary);

    color: #000;

}

/*=====================================
ACCESSIBILITY
=====================================*/

:focus-visible {

    outline: 2px solid var(--primary);

    outline-offset: 3px;

    box-shadow: var(--focus-ring);

}

:target {

    scroll-margin-top: calc(
        var(--header-height) + 20px
    );

}

.sr-only {

    position: absolute;

    width: 1px;

    height: 1px;

    padding: 0;

    margin: -1px;

    overflow: hidden;

    clip: rect(0, 0, 0, 0);

    white-space: nowrap;

    border: 0;

}

/*=====================================
HEADER
=====================================*/

.governance-header {

    position: sticky;

    top: 0;

    z-index: 1000;

    display: flex;

    align-items: center;

    justify-content: space-between;

    gap: 20px;

    min-height: var(--header-height);

    padding: 16px 30px;

    background: rgba(7, 11, 18, .95);

    -webkit-backdrop-filter: blur(14px);

    backdrop-filter: blur(14px);

    border-bottom: 1px solid var(--line);

}

.governance-brand {

    display: flex;

    flex-direction: column;

    flex-shrink: 0;

}

.governance-brand h1 {

    font-size: 28px;

    font-weight: 700;

    line-height: 1.2;

    letter-spacing: -.5px;

}

.governance-brand span {

    margin-top: 4px;

    font-size: 12px;

    color: var(--text-muted);

}

.governance-nav {

    display: flex;

    align-items: center;

    gap: 18px;

    flex-wrap: wrap;

}

.governance-nav a {

    position: relative;

    padding: 7px 2px;

    color: var(--text-muted);

    text-decoration: none;

    font-size: 14px;

    font-weight: 500;

    transition:
        color var(--transition);

}

.governance-nav a:hover,
.governance-nav a[aria-current="page"] {

    color: var(--primary);

}

.governance-nav a[aria-current="page"]::after {

    content: "";

    position: absolute;

    right: 0;

    bottom: 0;

    left: 0;

    height: 2px;

    background: var(--primary);

    border-radius: 2px;

}

.governance-actions {

    display: flex;

    align-items: center;

    gap: 10px;

    flex-shrink: 0;

}

.governance-actions button {

    min-height: 42px;

    padding: 11px 18px;

    border: 1px solid transparent;

    border-radius: var(--radius-sm);

    background: var(--primary);

    color: #000;

    font-weight: 700;

    transition:
        transform var(--transition),
        background var(--transition),
        box-shadow var(--transition);

}

.governance-actions button:hover {

    transform: translateY(-2px);

    box-shadow:
        0 5px 18px rgba(0, 212, 255, .2);

}

.governance-actions button:active {

    transform: translateY(0);

}

/*=====================================
MAIN
=====================================*/

.governance-main {

    width: min(
        var(--content-width),
        95%
    );

    margin-inline: auto;

    padding: 30px 0 60px;

}

/*=====================================
HERO
=====================================*/

.governance-hero {

    display: flex;

    align-items: center;

    justify-content: space-between;

    gap: 30px;

    padding: 50px;

    margin-bottom: 24px;

    border: 1px solid var(--line);

    border-radius: var(--radius-lg);

    background:
        linear-gradient(
            135deg,
            #08111c,
            #13223c
        );

    overflow: hidden;

}

.hero-content {

    max-width: 720px;

    min-width: 0;

}

.hero-content h2 {

    margin-bottom: 12px;

    font-size: clamp(34px, 5vw, 58px);

    line-height: 1.12;

    letter-spacing: -1.5px;

    overflow-wrap: anywhere;

}

.hero-content p {

    max-width: 680px;

    color: var(--text-muted);

    line-height: 1.8;

}

.hero-stats {

    display: grid;

    grid-template-columns:
        repeat(2, minmax(130px, 1fr));

    gap: 14px;

    flex-shrink: 0;

}

.hero-card {

    min-width: 0;

    padding: 22px;

    border: 1px solid var(--line);

    border-radius: 16px;

    background: var(--panel);

    text-align: center;

}

.hero-card span {

    display: block;

    margin-bottom: 10px;

    color: var(--text-muted);

    font-size: 13px;

}

.hero-card h3 {

    color: var(--primary);

    font-size: 24px;

    overflow-wrap: anywhere;

}

/*=====================================
STATISTICS GRID
=====================================*/

.stats-grid {

    display: grid;

    grid-template-columns:
        repeat(
            auto-fit,
            minmax(min(220px, 100%), 1fr)
        );

    gap: 16px;

    margin-bottom: 24px;

}

.stat-card {

    min-width: 0;

    padding: 22px;

    border: 1px solid var(--line);

    border-radius: var(--radius);

    background: var(--panel);

    box-shadow: var(--shadow);

    transition:
        transform var(--transition),
        border-color var(--transition);

}

.stat-card:hover {

    transform: translateY(-2px);

    border-color: rgba(0, 212, 255, .4);

}

.stat-card span {

    display: block;

    margin-bottom: 8px;

    color: var(--text-muted);

    font-size: 14px;

}

.stat-card h3 {

    font-size: 28px;

    line-height: 1.3;

    overflow-wrap: anywhere;

}

/*=====================================
PANELS
=====================================*/

.panel {

    min-width: 0;

    padding: 24px;

    margin-bottom: 22px;

    border: 1px solid var(--line);

    border-radius: var(--radius);

    background: var(--panel);

    box-shadow: var(--shadow);

}

.panel-header {

    display: flex;

    align-items: center;

    justify-content: space-between;

    flex-wrap: wrap;

    gap: 14px;

    margin-bottom: 20px;

}

.panel-header h2 {

    font-size: 22px;

    line-height: 1.35;

}

/*=====================================
FORMS
=====================================*/

form {

    display: grid;

    gap: 14px;

}

input,
select,
textarea {

    display: block;

    width: 100%;

    min-width: 0;

    padding: 14px;

    border: 1px solid var(--line);

    border-radius: 14px;

    background: var(--panel2);

    color: var(--text);

    outline: none;

    transition:
        border-color var(--transition),
        box-shadow var(--transition),
        background var(--transition);

}

input::placeholder,
textarea::placeholder {

    color: var(--text-subtle);

    opacity: 1;

}

input:focus,
select:focus,
textarea:focus {

    border-color: var(--primary);

    box-shadow: var(--focus-ring);

}

input[aria-invalid="true"],
select[aria-invalid="true"],
textarea[aria-invalid="true"] {

    border-color: var(--danger);

}

textarea {

    min-height: 160px;

    resize: vertical;

}

select {

    cursor: pointer;

}

input[type="checkbox"],
input[type="radio"] {

    width: auto;

    min-width: auto;

    accent-color: var(--primary);

}

input[type="checkbox"],
input[type="radio"],
input[type="range"] {

    cursor: pointer;

}

form button {

    min-height: 46px;

    padding: 14px;

    border: 1px solid transparent;

    border-radius: 14px;

    background: var(--primary);

    color: #000;

    font-weight: 700;

    transition:
        transform var(--transition),
        opacity var(--transition),
        box-shadow var(--transition);

}

form button:hover {

    transform: translateY(-1px);

    box-shadow:
        0 5px 18px rgba(0, 212, 255, .2);

}

form button:active {

    transform: translateY(0);

}

/*=====================================
GENERAL BUTTONS
=====================================*/

button {

    font-family: inherit;

}

button.secondary,
.btn-secondary {

    border: 1px solid var(--line);

    background: var(--panel2);

    color: var(--text);

}

button.danger,
.btn-danger {

    background: var(--danger);

    color: #fff;

}

button.success,
.btn-success {

    background: var(--success);

    color: #000;

}

/*=====================================
TABLES
=====================================*/

table {

    width: 100%;

    border-collapse: collapse;

    border-spacing: 0;

}

thead {

    background: var(--panel2);

}

th {

    padding: 14px;

    text-align: start;

    font-weight: 600;

    font-size: 13px;

    color: var(--text);

    white-space: nowrap;

}

td {

    padding: 14px;

    border-top: 1px solid var(--line);

    color: var(--text-muted);

    overflow-wrap: anywhere;

}

tbody tr {

    transition:
        background var(--transition);

}

tbody tr:hover {

    background: rgba(255, 255, 255, .025);

}

/*
Use .table-container around tables
to enable horizontal scrolling without
forcing the entire panel to overflow.
*/

.table-container {

    width: 100%;

    overflow-x: auto;

    overscroll-behavior-x: contain;

    border: 1px solid var(--line);

    border-radius: var(--radius-sm);

}

.table-container table {

    min-width: 650px;

}

.table-container th,
.table-container td {

    white-space: nowrap;

}

.table-container td {

    max-width: 320px;

    overflow: hidden;

    text-overflow: ellipsis;

}

.table-container:focus-visible {

    outline: 2px solid var(--primary);

    outline-offset: 3px;

}

/*=====================================
INFO GRID
=====================================*/

.info-grid {

    display: grid;

    grid-template-columns:
        repeat(
            auto-fit,
            minmax(min(220px, 100%), 1fr)
        );

    gap: 14px;

}

.info-card {

    min-width: 0;

    padding: 18px;

    border: 1px solid rgba(255, 255, 255, .04);

    border-radius: 14px;

    background: var(--panel2);

}

.info-card label {

    display: block;

    margin-bottom: 8px;

    color: var(--text-muted);

    font-size: 13px;

}

.info-card p {

    color: var(--primary);

    font-weight: 700;

    overflow-wrap: anywhere;

}

/*=====================================
STATUS
=====================================*/

.active {

    color: var(--success);

}

.pending {

    color: var(--warning);

}

.rejected {

    color: var(--danger);

}

.executed {

    color: var(--primary);

}

/*=====================================
STATUS BADGES
=====================================*/

.status-badge {

    display: inline-flex;

    align-items: center;

    justify-content: center;

    min-height: 26px;

    padding: 4px 10px;

    border: 1px solid currentColor;

    border-radius: 999px;

    font-size: 12px;

    font-weight: 700;

    line-height: 1.3;

    white-space: nowrap;

}

.status-badge.active {

    background: rgba(34, 197, 94, .1);

}

.status-badge.pending {

    background: rgba(245, 158, 11, .1);

}

.status-badge.rejected {

    background: rgba(239, 68, 68, .1);

}

.status-badge.executed {

    background: var(--primary-soft);

}

/*=====================================
LOGS
=====================================*/

.governance-logs {

    display: flex;

    flex-direction: column;

    gap: 10px;

    height: 320px;

    padding: 4px;

    overflow-y: auto;

    overscroll-behavior: contain;

}

.log-item {

    padding: 12px;

    border-left: 3px solid var(--primary);

    border-radius: 10px;

    background: #0b1322;

    font-family:
        "SFMono-Regular",
        Consolas,
        monospace;

    font-size: 13px;

    line-height: 1.6;

    overflow-wrap: anywhere;

}

.log-item.error {

    border-left-color: var(--danger);

}

.log-item.warning {

    border-left-color: var(--warning);

}

.log-item.success {

    border-left-color: var(--success);

}

/*=====================================
ALERTS AND FEEDBACK
=====================================*/

.alert {

    padding: 14px 16px;

    margin-bottom: 14px;

    border: 1px solid var(--line);

    border-radius: var(--radius-sm);

    background: var(--panel2);

    overflow-wrap: anywhere;

}

.alert-success {

    border-color: rgba(34, 197, 94, .4);

    color: var(--success);

}

.alert-warning {

    border-color: rgba(245, 158, 11, .4);

    color: var(--warning);

}

.alert-danger {

    border-color: rgba(239, 68, 68, .4);

    color: var(--danger);

}

.alert-info {

    border-color: rgba(0, 212, 255, .4);

    color: var(--primary);

}

/*=====================================
LOADING AND EMPTY STATES
=====================================*/

.loading,
.empty-state {

    display: flex;

    align-items: center;

    justify-content: center;

    min-height: 120px;

    padding: 24px;

    color: var(--text-muted);

    text-align: center;

}

.loading::after {

    content: "";

    width: 18px;

    height: 18px;

    margin-inline-start: 12px;

    border: 2px solid var(--line);

    border-top-color: var(--primary);

    border-radius: 50%;

    animation:
        governance-spin .8s linear infinite;

}

@keyframes governance-spin {

    to {
        transform: rotate(360deg);
    }

}

/*=====================================
SCROLLBAR
=====================================*/

* {

    scrollbar-width: thin;

    scrollbar-color:
        var(--primary)
        var(--panel2);

}

::-webkit-scrollbar {

    width: 8px;

    height: 8px;

}

::-webkit-scrollbar-track {

    background: var(--panel2);

}

::-webkit-scrollbar-thumb {

    background: var(--primary);

    border-radius: 20px;

}

::-webkit-scrollbar-thumb:hover {

    background: #38bdf8;

}

/*=====================================
FOOTER
=====================================*/

.governance-footer {

    display: flex;

    align-items: center;

    justify-content: center;

    flex-wrap: wrap;

    gap: 20px;

    padding: 30px;

    border-top: 1px solid var(--line);

    color: var(--text-muted);

    text-align: center;

}

/*=====================================
RTL SUPPORT
=====================================*/

[dir="rtl"] .governance-header,
[dir="rtl"] .governance-hero,
[dir="rtl"] .panel-header {

    direction: rtl;

}

[dir="rtl"] .log-item {

    border-left: 0;

    border-right: 3px solid var(--primary);

}

[dir="rtl"] .log-item.error {

    border-right-color: var(--danger);

}

[dir="rtl"] .log-item.warning {

    border-right-color: var(--warning);

}

[dir="rtl"] .log-item.success {

    border-right-color: var(--success);

}

/*=====================================
RESPONSIVE: TABLET
=====================================*/

@media (max-width: 1100px) {

    .governance-header {

        flex-wrap: wrap;

    }

    .governance-hero {

        flex-direction: column;

        align-items: flex-start;

    }

    .hero-content {

        max-width: 100%;

    }

    .hero-stats {

        width: 100%;

    }

}

/*=====================================
RESPONSIVE: MOBILE
=====================================*/

@media (max-width: 768px) {

    :root {

        --header-height: auto;

    }

    .governance-header {

        position: relative;

        flex-direction: column;

        align-items: stretch;

        padding: 16px 5%;

    }

    .governance-brand h1 {

        font-size: 24px;

    }

    .governance-nav {

        width: 100%;

        gap: 12px 18px;

    }

    .governance-nav a {

        font-size: 13px;

    }

    .governance-actions {

        width: 100%;

    }

    .governance-actions button {

        flex: 1;

    }

    .governance-main {

        width: 92%;

        padding-top: 20px;

    }

    .governance-hero {

        padding: 30px;

    }

    .hero-content h2 {

        font-size: clamp(30px, 7vw, 42px);

    }

    .hero-stats {

        grid-template-columns:
            repeat(2, minmax(0, 1fr));

    }

    .stats-grid {

        grid-template-columns:
            repeat(2, minmax(0, 1fr));

    }

    .panel {

        padding: 18px;

    }

    .panel-header {

        align-items: flex-start;

    }

    .table-container {

        max-width: 100%;

    }

}

/*=====================================
RESPONSIVE: SMALL MOBILE
=====================================*/

@media (max-width: 540px) {

    .governance-main {

        width: 94%;

    }

    .governance-hero {

        padding: 22px;

        border-radius: 18px;

    }

    .hero-content h2 {

        font-size: 30px;

    }

    .hero-stats {

        grid-template-columns: 1fr;

    }

    .stats-grid {

        grid-template-columns: 1fr;

    }

    .stat-card h3 {

        font-size: 24px;

    }

    .panel {

        padding: 16px;

    }

    .panel-header h2 {

        font-size: 19px;

    }

    .governance-footer {

        padding: 22px 14px;

        gap: 12px;

    }

}

/*=====================================
REDUCED MOTION
=====================================*/

@media (prefers-reduced-motion: reduce) {

    *,
    *::before,
    *::after {

        scroll-behavior: auto !important;

        animation-duration: .01ms !important;

        animation-iteration-count: 1 !important;

        transition-duration: .01ms !important;

    }

}

/*=====================================
HIGH CONTRAST
=====================================*/

@media (prefers-contrast: more) {

    :root {

        --line: #64748b;

        --text-muted: #cbd5e1;

    }

    input,
    select,
    textarea,
    .panel,
    .stat-card {

        border-width: 2px;

    }

}

/*=====================================
END OF GOVERNANCE STYLES
=====================================*/
