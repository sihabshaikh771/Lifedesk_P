# LifeDesk — Your Personal Management System
### Integrated Semester Project: Full Stack Development (FSD-1), DBMS & EDA/Data Visualization

[![Vite](https://img.shields.io/badge/Vite-6.2-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Frontend](https://img.shields.io/badge/Frontend-ES%20Modules%20%7C%20HTML5%20%7C%20CSS3-4F46E5)](#2-core-features--recent-uiux-upgrades)
[![Supabase](https://img.shields.io/badge/PostgreSQL%20%26%20Auth-Supabase%20RLS-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![MySQL](https://img.shields.io/badge/DBMS%20Academic-MySQL%208.0%20InnoDB%20BCNF-4479A1?logo=mysql&logoColor=white)](#4-database-architecture--security)
[![Chart.js](https://img.shields.io/badge/Visualizations-Chart.js%204.4-FF6384?logo=chartdotjs&logoColor=white)](https://www.chartjs.org/)
[![Python](https://img.shields.io/badge/EDA-Python%20%7C%20Pandas%20%7C%20Seaborn-3776AB?logo=python&logoColor=white)](https://pandas.pydata.org/)
[![Vercel](https://img.shields.io/badge/Deployed%20on-Vercel-000000?logo=vercel&logoColor=white)](https://vercel.com/)

---

## 1. Project Overview

**LifeDesk** is a modern personal management web application that consolidates everyday personal finance, asset tracking, document expiry monitoring, recurring bills, maintenance service logs, task reminders, exploratory data analysis, and team credits into a single, secure workspace.

The project satisfies all requirements for an **Integrated Engineering Semester Project**:
- **Full Stack Development (FSD-1):** Responsive Single-Page Application (SPA) built with **Vite**, **Vanilla JavaScript (ES Modules)**, **modular CSS3**, client-side routing, interactive spring-physics typography (**Text Repel / Attract**), and **Supabase BaaS** integration.
- **Database Management Systems (DBMS — Phases 1–4 + MySQL PowerShell):**
  - **Production Web Backend (`sql/`):** PostgreSQL schema normalized to **Third Normal Form (3NF)** across 7 relational tables, enforcing foreign key integrity, check constraints, indexes, triggers, and **Row Level Security (RLS)**.
  - **Academic MySQL BCNF Track (`dbms-project/`, `Phase_2_Deliverables/`, `MYSQL PowerShell/`):** Complete four-phase DBMS design and execution pipeline normalized to **Boyce-Codd Normal Form (BCNF)** across `7` InnoDB tables (`lifedesk_db` & `lifedesk_presentation_db`), lossless migration of all `1,100` dataset rows, dynamic SQL views, transaction control (`ROLLBACK` / `SAVEPOINT`), `EXPLAIN` index tuning, and a `17`-script PowerShell practical suite.
- **Exploratory Data Analysis (EDA) & Data Visualization:** Both an interactive in-app **EDA Lab** (`Chart.js`) and an offline **Python/Jupyter** analytics pipeline (`Pandas`, `NumPy`, `Matplotlib`, `Seaborn`) analyzing the 1,100-row, 40-column dataset.

---

## 2. Core Features & Recent UI/UX Upgrades

### Interactive Spring-Physics Typography (`src/js/utils/textRepel.js`)
- **Text Repel & Attract Effect:** Custom zero-dependency Vanilla ES Module spring-physics engine (`mode`, `radius`, `strength`, `stiffness`, `damping`, `mass`) applied selectively via `data-text-repel` to **10 key headings** in [`index.html`](index.html) (Landing/Auth hero headline, Sign-In/Create Account heading, Topbar active page heading, Expenses/Assets/Documents/Reminders empty-state titles, EDA Lab hero title, Profile hero name, and Team heading in subtle `attract` mode).
- **Dynamic Route & State Sync:** Synchronized cleanly via `setInteractiveHeadingText()` in [`src/js/router.js`](src/js/router.js), [`src/js/auth/authUI.js`](src/js/auth/authUI.js), and [`src/js/app.js`](src/js/app.js) while keeping tables, forms, numbers, and buttons strictly static.
- **Accessibility & Performance:** Splits text at word boundaries (`.text-repel-word` + `.text-repel-char` in [`src/css/components.css`](src/css/components.css)), preserves `aria-label` for screen readers, pauses `requestAnimationFrame` automatically at rest, and respects `prefers-reduced-motion: reduce` as well as touch-only pointers (`hover: none`, `pointer: coarse`).

### Authentication & Landing Experience
- **Split-Screen SaaS Hero + Auth:** Two-column layout featuring an atmospheric dark-indigo/slate showcase panel with floating glassmorphic preview widgets (*Today's Focus*, *Monthly Cashflow*, *Vault & Warranties*) paired with a high-contrast Sign In / Create Account card.
- **Form Polish & Micro-Interactions:** Animated segmented pill tabs, leading input icons, show/hide password eye toggles, dismissible Supabase configuration toast, and one-click **Explore Demo Mode** (`src/js/modules/demoData.js`) with pre-populated example data.

### Dashboard Overview (Command Center)
- **Live Summary Pills & Quick Actions:** Top command bar displaying **Net Cashflow**, **Upcoming Dues**, and **Urgent / Overdue** item counts alongside a tactile Quick Actions toolbar (`+ Add Expense`, `+ Add Asset`, `+ Add Document`, `+ Add Bill`, `+ Add Reminder`).
- **5 Upgraded KPI Cards (`₹` INR / `tabular-nums`):** *This Month's Spending* (with expense-to-income progress bar & daily average), *Total Assets Value* (with top asset share), *Pending Bills* (with overdue breakdown), *Pending Reminders* (with priority split), and *Expiring Documents* (with Expired/Soon counts).
- **Enhanced Chart.js Visualizations:**
  - **Expense Category Breakdown (Doughnut):** Center total callout inside the donut hole, rounded segments, and percentage tooltips.
  - **Monthly Cashflow (Bar):** Income vs. Expenses comparison with compact INR Y-axis formatting (`₹50k`, `₹1L`) and Net Savings in tooltips.
- **Operational Action Lists:** 2-column grid for *Upcoming Bills Due Soon* and *Expiring Documents*, plus *Pending Reminders & Tasks* with status/priority pills and `View All` navigation.

### Personal & Financial Modules
- **Expenses & Income (`src/js/modules/expenses.js`):** Full CRUD, Expense/Income type, category & payment mode tagging (`UPI`, `Credit Card`, `Debit Card`, `Net Banking`, `Cash`), search, and category filters.
- **Assets (`src/js/modules/assets.js`):** Full CRUD, purchase price/date, and dynamic warranty expiry countdown badges.
- **Documents (`src/js/modules/documents.js`):** Full CRUD, issue/expiry tracking, JPG/PNG/WebP/PDF attachment uploads (Supabase Storage with Base64 fallback), thumbnail previews, and lightbox viewer.
- **Bills (`src/js/modules/bills.js`):** Full CRUD, one-click `Pending` ↔ `Paid` status toggle, and overdue/due-soon highlighting.
- **Reminders (`src/js/modules/reminders.js`):** Full CRUD, inline completion checkboxes, and `Low` / `Medium` / `High` priority badges.
- **Maintenance (`src/js/modules/maintenance.js`):** Full CRUD linked directly to `assets` via foreign key (`asset_id`) with total service cost tracking.
- **Analytics & Reports (`src/js/app.js`):** Lifetime KPIs (Total Expenses, Total Income, Net Balance) and 3 Chart.js charts.
- **User Profile & Settings (`#view-profile`):** Two-column Bento hub with gradient identity hero card, one-click **Copy Supabase Auth UID**, and a structured *Database & Security* trust card.

### Exploratory Data Analysis (EDA) Lab (`src/js/modules/edaLab.js`)
- **Studio Hero & Toolbar:** Gradient header with **Run Cleaning Audit**, **Download CSV**, and drag-and-drop **Upload Custom CSV** controls.
- **Color-Coded KPIs & Audit Scorecard:** Tracks 1,100 records, 40 columns, cumulative spend (`₹2,540,288.79`), and time horizon (`2025-10-01` to `2026-10-19`), plus a 4-pill *Audit Health Scorecard* (Missing Values, Duplicate Primary Keys, IQR Outliers, 3NF Integrity).
- **Parametric Descriptive Statistics:** Color-coded 7-column table (`Count`, `Mean`, `Median`, `Std Dev`, `Min`, `Max`) with skewness guidance.
- **4 Interactive Visualizations & 50/30/20 Breakdown:** *Monthly Expenditure Trend* (gradient line/area), *Spending by Category* (doughnut), *Payment Mode Share* (horizontal bar), and *Need Classification* (Essential vs. Non-Essential doughnut + 50/30/20 financial health panel), plus a searchable, paginated dataset browser.

### Dedicated Team & Contributions Page (`#view-team`)
- Accessible directly from the sidebar (`👥 Team & Contributions`), showcasing each contributor's monogram avatar, PRN/Roll Number, role badge, and technical contributions.

---

## 3. Team Members & Contributions

| Team Member | PRN / Roll Number | Role | Key Contributions |
| :--- | :--- | :--- | :--- |
| **Sihab Shaikh** | `SCFU425037` | Frontend & EDADV | Core frontend structure/modules and Exploratory Data Analysis & Visualization (EDADV) lab and analytics charts |
| **Sagar Chityal** | `SCFU425049` | Frontend Contribution | Redesigned landing/auth screen, Bento-grid Dashboard Overview, Profile page, Team page, EDA Lab UI polish, and Vercel frontend setup |
| **MD Razi Attar** | `SCFU425051` | Backend, DBMS & Frontend | PostgreSQL/Supabase 3NF database design, Row Level Security (RLS) policies, backend data flow, and supporting frontend work |
| **Pushkar Gajjam** | `SCFU425063` | Planning & Frontend / EDADV | Planning of the project and supporting frontend development and EDADV-related work |

---

## 4. Database Architecture & Security

LifeDesk uses **PostgreSQL** hosted on **Supabase Cloud**, normalized to **Third Normal Form (3NF)** to eliminate insertion, update, and deletion anomalies:

```
                   +------------------------+
                   |   auth.users (Supabase)|
                   +------------------------+
                               | 1:1 (handle_new_user trigger)
                               v
                     +-------------------+
                     | public.profiles   |
                     +-------------------+
                               |
    +--------------+-----------+-----------+--------------+--------------+
    | 1:N          | 1:N                   | 1:N          | 1:N          | 1:N
    v              v                       v              v              v
[assets]      [documents]             [expenses]       [bills]     [reminders]
    | 1:N (ON DELETE SET NULL)
    v
[maintenance]
```

- **Row Level Security (RLS):** Enabled on all 7 tables (`profiles`, `assets`, `documents`, `expenses`, `bills`, `reminders`, `maintenance`). Every policy enforces strict user isolation:
  ```sql
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)
  ```
- **SQL Setup Files:** Use [`sql/database_schema.sql`](sql/database_schema.sql) for a fresh Supabase setup (matching the frontend `*_id` primary keys) or [`sql/database_migration_existing.sql`](sql/database_migration_existing.sql) and [`sql/database_verification.sql`](sql/database_verification.sql) for updating an existing database.

### Academic MySQL 8.0 BCNF Track & PowerShell Practical (`SC2110`)
- **Phases 1–4 Documentation & Normalization (`dbms-project/` & `Phase_2_Deliverables/`):**
  - **Phase 1 ([`dbms-project/phase-1/`](dbms-project/phase-1/)):** Dataset audit of all `1,100` rows x `40` columns, entity/key discovery, functional dependencies, and schema reconciliation.
  - **Phase 2 ([`Phase_2_Deliverables/`](Phase_2_Deliverables/)):** ER diagrams (`.png`/`.pdf`), attribute workbook (`.xlsx`), design decisions, and report (`.docx`/`.pdf`).
  - **Phase 3 ([`dbms-project/phase-3/`](dbms-project/phase-3/)):** Complete `UNF -> 1NF -> 2NF -> 3NF -> BCNF` decomposition proofs yielding **7 BCNF relations** (`users`, `expense_categories`, `asset_types`, `assets`, `documents`, `expenses`, `reminders`), omitting the 9 derived CSV snapshot columns.
  - **Phase 4 ([`dbms-project/phase-4/`](dbms-project/phase-4/)):** Validated MySQL `8.0.46` (`InnoDB`, `utf8mb4`) implementation (`lifedesk_db`) with `31` named constraints, `16` secondary indexes, `6` dynamic views, `32` analytical queries + `EXPLAIN`, ACID transaction tests, deterministic CSV ETL (`import_dataset.py` -> `data.sql`), and validation/implementation reports (`.md`/`.docx`/`.pdf`).
- **Standalone Presentation Environment ([`MYSQL PowerShell/`](MYSQL%20PowerShell/)):**
  - Runs strictly against isolated database `lifedesk_presentation_db` via `17` sequentially ordered scripts (`01_database_setup.sql`–`17_reset_database.sql`), paired with [`README_POWERSHELL.md`](MYSQL%20PowerShell/README_POWERSHELL.md), [`PRESENTATION_GUIDE.md`](MYSQL%20PowerShell/PRESENTATION_GUIDE.md), [`VIVA_QUESTIONS.md`](MYSQL%20PowerShell/VIVA_QUESTIONS.md) (`45` Q&As), and [`query_execution_order.txt`](MYSQL%20PowerShell/query_execution_order.txt).

---

## 5. Project Directory Structure

```
Lifedesk_P/
├── index.html                           # SPA shell (Auth, 10+ views, 7 modals, data-text-repel headings)
├── package.json                         # Vite 6.2, @supabase/supabase-js, Chart.js
├── vite.config.js                       # Vite dev server config (port 5173)
├── vercel.json                          # Vercel Services config (app -> Vite)
├── .env.example                         # Environment variable template
├── LIFEDESK_COMPLETE_BACKEND_AND_PROJECT_REPORT.md  # Full architecture & backend technical report
├── public/data/lifedesk_dataset.csv     # 1,100-row dataset served to EDA Lab
├── sql/                                 # Supabase PostgreSQL 3NF schemas, RLS, migration & audit scripts
├── src/
│   ├── css/                             # main.css, layout.css, components.css (TextRepel), modules.css
│   └── js/
│       ├── config/supabase.js           # Supabase client & env validation
│       ├── auth/                        # authService.js, authUI.js
│       ├── charts/dashboardCharts.js    # Chart.js Donut, Bar & Pie charts
│       ├── modules/                     # dashboard, expenses, assets, documents, bills, reminders, maintenance, demoData, edaLab
│       ├── utils/                       # dom.js, formatters.js, textRepel.js
│       ├── router.js                    # Client-side view router
│       └── app.js                       # Application bootstrap & state wiring
├── dbms-project/
│   ├── phase-1/                         # Dataset analysis, FDs, entities, relationships, CSV profiles
│   ├── phase-3/                         # Normalization proofs (1NF-BCNF), Excel workbook & reports
│   └── phase-4/                         # MySQL 8.0 BCNF schema, data.sql, views, 32 queries, ACID & reports
├── Phase_2_Deliverables/                # ER diagrams (.png/.pdf), entity workbook (.xlsx) & Phase 2 report
├── MYSQL PowerShell/                    # 17 numbered MySQL presentation scripts + PowerShell/Viva guides
├── eda/
│   ├── requirements.txt                 # pandas, numpy, matplotlib, seaborn, jupyter
│   ├── export_data.py                   # SHA-256 PII anonymizer utility
│   ├── lifedesk_eda.ipynb               # Offline Jupyter EDA notebook
│   └── sample_data/                     # Raw & anonymized 1,100-row CSV datasets
└── project-documentation/               # Technical report, architecture, DB, API & setup docs
```

---

## 6. Local Setup, MySQL Presentation & Vercel Deployment

### Local Frontend Development
1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and add your Supabase project keys (**Project Settings → API**):
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-anon-key-here
   ```
   *(Never commit `.env.local` or expose your `service_role` secret key in the frontend.)*
3. **Set up Supabase SQL:** Run [`sql/database_schema.sql`](sql/database_schema.sql) in your Supabase **SQL Editor**.
4. **Start the dev server or build:**
   ```bash
   npm run dev      # http://localhost:5173 (or click Explore Demo Mode without Supabase keys)
   npm run build    # Production bundle via Vite
   ```

### MySQL DBMS Presentation via Windows PowerShell (Optional)
Run the isolated BCNF presentation database (`lifedesk_presentation_db`) directly in Windows PowerShell using MySQL 8.0+:
```powershell
cd "MYSQL PowerShell"
mysql -u root -p
```
Inside `mysql>`, execute the setup and demo scripts in order (avoiding Windows PowerShell's reserved `<` redirection operator):
```sql
SOURCE 01_database_setup.sql;
SOURCE 02_create_tables.sql;
SOURCE 03_insert_complete_dataset.sql;
SOURCE 04_verify_database.sql;
SOURCE 12_views.sql;
SOURCE 16_presentation_demo.sql;
```
See [`MYSQL PowerShell/README_POWERSHELL.md`](MYSQL%20PowerShell/README_POWERSHELL.md) and [`MYSQL PowerShell/query_execution_order.txt`](MYSQL%20PowerShell/query_execution_order.txt) for all 17 scripts, troubleshooting, and viva prep.

### Offline EDA Notebook (Optional)
```bash
py -m pip install -r eda/requirements.txt
py eda/export_data.py
jupyter notebook eda/lifedesk_eda.ipynb
```

### Deploying on Vercel
1. Connect the repository to **Vercel** (configured via [`vercel.json`](vercel.json) with `"framework": "vite"`).
2. In **Vercel Project Settings → Environment Variables**, add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
3. If deploying from a branch or pull request, authorize the pull request / branch deployment in Vercel if prompted, then trigger a production build (`vite build`).
