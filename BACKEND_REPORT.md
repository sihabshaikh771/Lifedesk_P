# LifeDesk — Backend Technical Report

**Program:** B.Tech AIML • Semester 3  
**Project:** LifeDesk (Personal Management System — Integrated Semester Project: FSD-1, DBMS & EDA/DV)  
**Backend Stack:** Supabase (PostgreSQL, PostgREST, GoTrue Auth, Supabase Storage) + `@supabase/supabase-js` (`^2.49.1`)  
**Date:** December 1, 2026

---

## 1. Executive Summary

LifeDesk uses a **Backend-as-a-Service (BaaS)** architecture powered by **Supabase** and **PostgreSQL**, eliminating custom middleware boilerplate while enforcing strict relational integrity and row-level authorization directly inside the database engine.

All backend functionality is organized around four pillars:
1. **Normalized Relational Database (DBMS):** Seven tables in **Third Normal Form (3NF)** (`profiles`, `assets`, `documents`, `expenses`, `bills`, `reminders`, `maintenance`) with UUID primary keys, foreign key constraints, check constraints, and 11 B-tree performance indexes.
2. **Authentication & Automated Provisioning:** Email/password authentication via **Supabase Auth (GoTrue)** with JWT session persistence, auto-refresh, and a `SECURITY DEFINER` PostgreSQL trigger (`on_auth_user_created`) that provisions `public.profiles` records automatically.
3. **Database-Enforced Authorization (RLS):** **Row Level Security (RLS)** enabled on all 7 public tables, restricting `SELECT`, `INSERT`, `UPDATE`, and `DELETE` operations exclusively to records owned by `auth.uid()`.
4. **Client Data-Access, Storage & Privacy Utilities:** Modular ES data services in `src/js/modules/` communicating over PostgREST and Supabase Storage (bucket `documents`), paired with SQL migration/audit scripts in `sql/` and a SHA-256 PII anonymization utility in `eda/export_data.py`.

---

## 2. Backend System Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend ES Modules (Browser / Vite)"]
        AuthUI["authUI.js & authService.js"]
        Modules["Domain Modules<br/>(expenses, assets, documents,<br/>bills, reminders, maintenance)"]
        SupaClient["supabase.js<br/>(createClient + Env Guard)"]
    end

    subgraph Supabase["Supabase BaaS Platform"]
        GoTrue["GoTrue Auth<br/>(JWT Issue & Refresh)"]
        PostgREST["PostgREST API<br/>(Auto-generated REST & Joins)"]
        Storage["Supabase Storage<br/>(Bucket: 'documents')"]
    end

    subgraph Postgres["PostgreSQL Database"]
        AuthUsers["auth.users"]
        Trigger["Trigger: on_auth_user_created<br/>handle_new_user()"]
        PublicTables["public Schema (7 3NF Tables)<br/>RLS Policies + Constraints + Indexes"]
    end

    AuthUI --> SupaClient
    Modules --> SupaClient
    SupaClient -->|"SignUp / SignIn / Session"| GoTrue
    SupaClient -->|"CRUD + FK Joins (JWT)"| PostgREST
    SupaClient -->|"File Upload & Public URL"| Storage
    GoTrue --> AuthUsers
    AuthUsers -->|"AFTER INSERT"| Trigger
    Trigger --> PublicTables
    PostgREST -->|"auth.uid() = user_id"| PublicTables
```

### Core Backend & Database Files

| File | Responsibility |
| :--- | :--- |
| `src/js/config/supabase.js` | Initializes the singleton Supabase client from `VITE_SUPABASE_*` env vars and exports `isConfigured`. |
| `src/js/auth/authService.js` | Manages `initAuth`, `signUp`, `signIn`, `signOut`, `fetchProfile`, and auth state listeners. |
| `sql/database_schema.sql` | Canonical fresh-install DDL (7 tables, indexes, role grants, RLS policies, profile trigger). |
| `sql/schema.sql` | Earlier baseline DDL variant (uses generic `id` PKs; see Section 7 for reconciliation notes). |
| `sql/database_migration_existing.sql` | Idempotent, non-destructive migration script adding missing columns, grants, RLS, indexes, and trigger. |
| `sql/database_rls_policies.sql` | Standalone RLS enablement, `authenticated` role grants, and isolation policies. |
| `sql/database_audit.sql` | Read-only schema, constraint, index, policy, grant, trigger, and row-count inspection script. |
| `sql/database_verification.sql` | Post-migration check confirming required columns, RLS flags, policies, and grants. |
| `sql/DATABASE_SETUP_GUIDE.md` | Step-by-step operator instructions for running migrations and verification in Supabase SQL Editor. |
| `eda/export_data.py` | Anonymizes `user_name` with SHA-256 pseudonyms for safe academic EDA exports. |

---

## 3. Relational Database Design & Normalization (3NF)

### 3.1 Entity-Relationship Diagram

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1 (id = id)"
    AUTH_USERS ||--o{ ASSETS : "1:N (user_id)"
    AUTH_USERS ||--o{ DOCUMENTS : "1:N (user_id)"
    AUTH_USERS ||--o{ EXPENSES : "1:N (user_id)"
    AUTH_USERS ||--o{ BILLS : "1:N (user_id)"
    AUTH_USERS ||--o{ REMINDERS : "1:N (user_id)"
    AUTH_USERS ||--o{ MAINTENANCE : "1:N (user_id)"
    ASSETS ||--o{ MAINTENANCE : "1:N optional (asset_id, ON DELETE SET NULL)"

    PROFILES {
        uuid id PK
        text full_name
        timestamptz created_at
        timestamptz updated_at
    }
    ASSETS {
        uuid asset_id PK
        uuid user_id FK
        text asset_name
        text category
        date purchase_date
        numeric purchase_price
        date warranty_end_date
        text notes
        timestamptz created_at
    }
    DOCUMENTS {
        uuid document_id PK
        uuid user_id FK
        text document_name
        text category
        date issue_date
        date expiry_date
        text notes
        timestamptz created_at
    }
    EXPENSES {
        uuid expense_id PK
        uuid user_id FK
        numeric amount
        text type
        text category
        date expense_date
        text payment_mode
        text note
        timestamptz created_at
    }
    BILLS {
        uuid bill_id PK
        uuid user_id FK
        text bill_name
        numeric amount
        date due_date
        text status
        text category
        text notes
        timestamptz created_at
    }
    REMINDERS {
        uuid reminder_id PK
        uuid user_id FK
        text title
        date due_date
        text priority
        text status
        text notes
        timestamptz created_at
    }
    MAINTENANCE {
        uuid maintenance_id PK
        uuid user_id FK
        uuid asset_id FK
        date service_date
        text description
        numeric cost
        timestamptz created_at
    }
```

### 3.2 Normalization Verification (1NF -> 2NF -> 3NF)

- **First Normal Form (1NF):** All attributes hold atomic values (`TEXT`, `NUMERIC(12,2)`, `DATE`, `TIMESTAMPTZ`, `UUID`); no multi-valued or repeating columns exist, and every row is uniquely identified by a UUID primary key (`gen_random_uuid()`).
- **Second Normal Form (2NF):** Every table uses a single-column surrogate UUID primary key, eliminating the possibility of partial functional dependencies on composite keys.
- **Third Normal Form (3NF):** Non-key attributes depend strictly on the primary key:
  - User account attributes (`email`, password hashes, auth metadata) reside in `auth.users`, while display profile attributes reside in `public.profiles`.
  - Asset maintenance logs in `public.maintenance` reference `public.assets(asset_id)` via a foreign key rather than duplicating `asset_name`, `category`, or `purchase_price` inside maintenance rows—preventing update, insertion, and deletion anomalies.

### 3.3 Detailed Table & Constraint Specifications

Based on the canonical schema in `sql/database_schema.sql` (which aligns with `sql/database_verification.sql` and the frontend module queries):

| Table | Primary Key | Foreign Keys & Delete Rules | Domain / Check Constraints & Defaults |
| :--- | :--- | :--- | :--- |
| **`public.profiles`** | `id` (`UUID`) | `id -> auth.users(id)` (`ON DELETE CASCADE`) | `created_at TIMESTAMPTZ DEFAULT NOW()`, `updated_at TIMESTAMPTZ DEFAULT NOW()` |
| **`public.assets`** | `asset_id` (`UUID`) | `user_id -> auth.users(id)` (`ON DELETE CASCADE`, `NOT NULL`) | `asset_name NOT NULL`, `category NOT NULL`, `purchase_price NUMERIC(12,2) DEFAULT 0.00 CHECK (purchase_price >= 0)` |
| **`public.documents`** | `document_id` (`UUID`) | `user_id -> auth.users(id)` (`ON DELETE CASCADE`, `NOT NULL`) | `document_name NOT NULL`, `category NOT NULL`, `issue_date DATE`, `expiry_date DATE` |
| **`public.expenses`** | `expense_id` (`UUID`) | `user_id -> auth.users(id)` (`ON DELETE CASCADE`, `NOT NULL`) | `amount NUMERIC(12,2) NOT NULL CHECK (amount > 0)`, `type DEFAULT 'Expense' CHECK (type IN ('Expense', 'Income'))`, `expense_date DEFAULT CURRENT_DATE`, `payment_mode DEFAULT 'UPI'` |
| **`public.bills`** | `bill_id` (`UUID`) | `user_id -> auth.users(id)` (`ON DELETE CASCADE`, `NOT NULL`) | `bill_name NOT NULL`, `amount NUMERIC(12,2) NOT NULL CHECK (amount > 0)`, `due_date NOT NULL`, `status DEFAULT 'Pending' CHECK (status IN ('Pending', 'Paid'))`, `category DEFAULT 'Utilities'` |
| **`public.reminders`** | `reminder_id` (`UUID`) | `user_id -> auth.users(id)` (`ON DELETE CASCADE`, `NOT NULL`) | `title NOT NULL`, `due_date NOT NULL`, `priority DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High'))`, `status DEFAULT 'Pending' CHECK (status IN ('Pending', 'Completed'))` |
| **`public.maintenance`** | `maintenance_id` (`UUID`) | `user_id -> auth.users(id)` (`ON DELETE CASCADE`, `NOT NULL`); `asset_id -> public.assets(asset_id)` (`ON DELETE SET NULL`) | `service_date DEFAULT CURRENT_DATE NOT NULL`, `description NOT NULL`, `cost NUMERIC(12,2) DEFAULT 0.00 CHECK (cost >= 0)` |

> Using `ON DELETE SET NULL` on `maintenance.asset_id` ensures that deleting an asset preserves historical maintenance spending records as general service logs rather than silently altering historical expenditure totals.

### 3.4 Indexing Strategy

Eleven B-tree indexes are defined in `sql/database_schema.sql` and `sql/database_migration_existing.sql` to accelerate RLS `user_id` filtering, foreign key joins, and chronological sorting:

- **Per-User Isolation Indexes:** `idx_assets_user_id`, `idx_documents_user_id`, `idx_expenses_user_id`, `idx_bills_user_id`, `idx_reminders_user_id`, `idx_maintenance_user_id`
- **Relational Join Index:** `idx_maintenance_asset_id` on `public.maintenance(asset_id)`
- **Date / Expiry Range Indexes:** `idx_documents_expiry`, `idx_expenses_date`, `idx_bills_due_date`, `idx_reminders_due_date`

---

## 4. Authentication, Trigger Automation & Security Architecture

### 4.1 Client Configuration & Credential Safety

In `src/js/config/supabase.js` and `.env.example`:
- Credentials are read strictly from Vite environment variables (`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`).
- Placeholder values (`your-project-id`, `your-supabase-publishable`) are rejected by `isConfigured`, preventing unconfigured client initialization.
- The `service_role` secret key is never exposed or referenced in frontend code; all authorization is enforced server-side by PostgreSQL RLS.
- Auth options enable `persistSession: true`, `autoRefreshToken: true`, and `detectSessionInUrl: true`.

### 4.2 Authentication Lifecycle

Implemented in `src/js/auth/authService.js`:
- **Session Restoration (`initAuth`):** Calls `supabase.auth.getSession()` on startup, resolves the user's profile via `fetchProfile`, and registers a reactive `supabase.auth.onAuthStateChange` subscription to broadcast login/logout transitions across the app.
- **Registration (`signUp`):** Calls `supabase.auth.signUp({ email, password, options: { data: { full_name } } })`, passing `full_name` into `auth.users.raw_user_meta_data`.
- **Sign-In / Sign-Out (`signIn`, `signOut`):** Uses `supabase.auth.signInWithPassword()` and `supabase.auth.signOut()`, clearing in-memory `currentUser` and `currentProfile` state on logout.
- **Profile Resolution (`fetchProfile`):** Queries `public.profiles` (`select('id, full_name, created_at').eq('id', user.id).maybeSingle()`) with a resilient fallback to `user.user_metadata.full_name` or the email prefix.

### 4.3 Automated Profile Provisioning Trigger

Both `sql/database_schema.sql` and `sql/database_migration_existing.sql` attach an `AFTER INSERT` trigger (`on_auth_user_created`) to `auth.users`:
- Executes `public.handle_new_user()` with `SECURITY DEFINER` privileges so it can write to `public.profiles` immediately upon user registration.
- Extracts `full_name` from `NEW.raw_user_meta_data->>'full_name'` or falls back to `split_part(NEW.email, '@', 1)`.
- Uses `ON CONFLICT (id) DO NOTHING` for idempotency.

### 4.4 Role Grants & Row Level Security (RLS)

Defined in `sql/database_rls_policies.sql`:
1. **Schema & Table Grants:** `GRANT USAGE ON SCHEMA public TO anon, authenticated` and `GRANT ALL ON TABLE public.<table_name> TO authenticated` for all 7 tables—explicitly resolving PostgreSQL `42501` permission-denied errors while keeping `anon` restricted from table manipulation.
2. **RLS Enforcement:** `ALTER TABLE public.<table_name> ENABLE ROW LEVEL SECURITY` on all 7 tables.
3. **Isolation Policies (`FOR ALL TO authenticated`):**
   - `public.profiles`: `USING (auth.uid() = id) WITH CHECK (auth.uid() = id)`
   - `assets`, `documents`, `expenses`, `bills`, `reminders`, `maintenance`: `USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)`

---

## 5. Data-Access, Storage & CRUD API Layer

Each domain module in `src/js/modules/` acts as the client-side repository layer over PostgREST and Supabase Storage, gated by `isDemoMode()` (which routes unauthenticated explorers to local in-memory mock data in `src/js/modules/demoData.js` without touching Supabase).

| Module | Table / Bucket | Read Query & Ordering | Write / Delete Operations | Special Backend Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `src/js/modules/assets.js` | `assets` | `select('*').eq('user_id', user.id).order('created_at', { ascending: false })` | `insert([payload])`, `update(payload).eq('asset_id', id).eq('user_id', user.id)`, `delete().eq('asset_id', id)` | Defensive PK read (`item.asset_id \|\| item.id`). |
| `src/js/modules/expenses.js` | `expenses` | `select('*').eq('user_id', user.id).order('expense_date', { ascending: false })` | `insert`, `update`, `delete` filtered by `expense_id` + `user_id` | Supports both `'Expense'` and `'Income'` types + `payment_mode`. |
| `src/js/modules/documents.js` | `documents` + Storage bucket `'documents'` | `select('*').eq('user_id', user.id).order('expiry_date', { ascending: true, nullsFirst: false })` | `insert`, `update`, `delete` filtered by `document_id` + `user_id` | Uploads attachments to `${user.id}/${Date.now()}_${sanitizedName}` via `supabase.storage.from('documents').upload(...)` and retrieves `getPublicUrl()`; falls back to base64 `FileReader` Data URL if Storage upload fails. |
| `src/js/modules/bills.js` | `bills` | `select('*').eq('user_id', user.id).order('due_date', { ascending: true })` | Full CRUD + lightweight `updateBillStatus(id, newStatus)` partial update | Toggles `'Pending'` <-> `'Paid'` directly in PostgreSQL. |
| `src/js/modules/reminders.js` | `reminders` | `select('*').eq('user_id', user.id).order('due_date', { ascending: true })` | Full CRUD + `updateReminderStatus(id, newStatus)` partial update | Checkbox toggles `'Pending'` <-> `'Completed'`. |
| `src/js/modules/maintenance.js` | `maintenance` | `select('*, assets (asset_id, asset_name)').eq('user_id', user.id).order('service_date', { ascending: false })` | `insert`, `update`, `delete` filtered by `maintenance_id` + `user_id` | Executes a **PostgREST foreign-key relational join** against `public.assets` to resolve linked asset names server-side. |

---

## 6. Database Maintenance, Auditing & Data Anonymization

1. **Non-Destructive Migration (`sql/database_migration_existing.sql`):**
   Safely upgrades existing Supabase instances using `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` (`assets.notes`, `expenses.type`, `expenses.payment_mode`, `documents.notes`, `bills.category`, `bills.notes`, `reminders.notes`, `profiles.updated_at`), applies role grants, recreates RLS policies idempotently, builds all 11 indexes, and installs `handle_new_user()`.
2. **Schema & Security Audit (`sql/database_audit.sql`):**
   Provides 11 read-only diagnostic queries inspecting `information_schema` tables/columns/constraints/referential rules, `pg_indexes`, `pg_tables.rowsecurity`, `pg_policies`, `role_table_grants`, triggers, and live row counts across all 7 tables.
3. **Post-Migration Verification (`sql/database_verification.sql`):**
   Validates that every expected column, RLS flag (`rls_enabled = true`), user isolation policy, and `authenticated` table grant is active after migration.
4. **Academic EDA Privacy Utility (`eda/export_data.py`):**
   Reads `eda/sample_data/lifedesk_dataset.csv`, deterministically hashes `user_name` into `USER_<6-HEX>` pseudonyms using `hashlib.sha256`, and writes `eda/sample_data/anonymized_lifedesk_export.csv`.

---

## 7. Technical Audit Findings & Recommendations

Reviewing the SQL DDL alongside the runtime JavaScript modules highlights four concrete alignment items for future hardening:

1. **Reconcile `sql/schema.sql` vs `sql/database_schema.sql`:**
   - `sql/schema.sql` defines primary keys as `id`, includes `profiles.email`, `expenses.is_recurring`, and `'Overdue'` in `bills.status` `CHECK`, whereas `sql/database_schema.sql`, `sql/database_verification.sql`, and all `.eq('<entity>_id', id)` calls in `src/js/modules/*.js` expect entity-prefixed PKs (`asset_id`, `document_id`, `expense_id`, `bill_id`, `reminder_id`, `maintenance_id`).
   - *Recommendation:* Treat `sql/database_schema.sql` as the single source of truth and update or deprecate `sql/schema.sql` (referenced in `README.md`) to prevent fresh deployments from hitting column-mismatch errors.
2. **Add Document Attachment Columns & Storage Policies to DDL:**
   - `src/js/modules/documents.js` writes `file_path`, `file_name`, and `file_type` into `public.documents` and uploads files to the `'documents'` Storage bucket, but those three `TEXT` columns and `storage.objects` bucket/RLS DDL statements are absent from `sql/database_schema.sql` and `sql/database_migration_existing.sql`.
   - *Recommendation:* Add `file_path TEXT`, `file_name TEXT`, and `file_type TEXT` to `public.documents` DDL and document the Supabase Storage bucket setup and `storage.objects` RLS policies (`auth.uid()::text = (storage.foldername(name))[1]`).
3. **Prefer Signed URLs Over Public URLs for Sensitive Documents:**
   - `uploadFileToStorage()` in `src/js/modules/documents.js` calls `getPublicUrl(filePath)`, which requires a public bucket. For personal identity documents (passports, licenses, insurance), switching to a private bucket with `createSignedUrl(filePath, expiresIn)` protects attachments from unauthenticated URL guessing.
4. **Automate `profiles.updated_at` Maintenance:**
   - `public.profiles.updated_at` defaults to `NOW()` on creation, and adding a `BEFORE UPDATE` trigger would keep it accurate if profile editing is enabled later.
