/**
 * LifeDesk - EDA Lab (Exploratory Data Analysis & Visualization)
 * Interactive analytics studio supporting built-in synthetic finance data
 * and custom client-side CSV uploads with dynamic statistics, cleaning audit,
 * Chart.js visualizations, search, multi-filtering, and pagination.
 */
import { Chart, registerables } from 'chart.js';
import { formatCurrency, escapeHtml } from '../utils/formatters.js';
import { showToast } from '../utils/dom.js';

Chart.register(...registerables);

const DEFAULT_DATASET_URL = '/data/lifedesk_dataset.csv';

let rawDataset = [];
let filteredDataset = [];
let datasetHeaders = [];
let activeCols = {};
let datasetMeta = {
  sourceName: 'lifedesk_dataset.csv',
  sourceLabel: 'Built-in LifeDesk Synthetic Dataset',
  isCustom: false,
  fileSizeBytes: null,
  loadedAt: null
};

let currentPage = 1;
let pageSize = 12;
let controlsBound = false;

let chartMonthly = null;
let chartCategory = null;
let chartPayment = null;
let chartNeed = null;

/**
 * Initialize EDA Lab: load default dataset if not yet loaded, then render UI
 */
export async function initEdaLab() {
  const container = document.getElementById('view-eda');
  if (!container) return;

  setupEdaControls();

  if (rawDataset.length === 0) {
    await loadDefaultDataset();
  } else {
    renderAllEdaViews();
  }
}

async function loadDefaultDataset() {
  setEdaLoading(true);
  setEdaError(null);

  try {
    const res = await fetch(DEFAULT_DATASET_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status} while fetching dataset`);
    const csvText = await res.text();
    const parsed = parseCSV(csvText);

    if (parsed.rows.length === 0) {
      throw new Error('The default dataset file contains no data rows.');
    }

    rawDataset = parsed.rows;
    datasetHeaders = parsed.headers;
    activeCols = resolveColumns(datasetHeaders, rawDataset);
    filteredDataset = [...rawDataset];
    currentPage = 1;

    datasetMeta = {
      sourceName: 'lifedesk_dataset.csv',
      sourceLabel: 'Built-in LifeDesk Synthetic Personal Finance Dataset',
      isCustom: false,
      fileSizeBytes: new Blob([csvText]).size,
      loadedAt: new Date()
    };

    const resetDatasetBtn = document.getElementById('btn-eda-reset-dataset');
    if (resetDatasetBtn) resetDatasetBtn.classList.add('hidden');

    populateFilterDropdowns();
    resetFilterControls();
    renderAllEdaViews();
  } catch (err) {
    console.error('Error loading EDA dataset:', err);
    setEdaError(err.message || 'Could not load EDA dataset.');
    showToast('Could not load EDA dataset: ' + err.message, 'error');
  } finally {
    setEdaLoading(false);
  }
}

function setEdaLoading(isLoading) {
  const loadingEl = document.getElementById('eda-loading-state');
  const workspaceEl = document.getElementById('eda-workspace-content');
  if (loadingEl) loadingEl.classList.toggle('hidden', !isLoading);
  if (workspaceEl && isLoading) workspaceEl.classList.add('hidden');
  else if (workspaceEl && rawDataset.length > 0) workspaceEl.classList.remove('hidden');
}

function setEdaError(message) {
  const errorEl = document.getElementById('eda-error-state');
  const errorMsgEl = document.getElementById('eda-error-message');
  const workspaceEl = document.getElementById('eda-workspace-content');

  if (!errorEl) return;
  if (message) {
    if (errorMsgEl) errorMsgEl.textContent = message;
    errorEl.classList.remove('hidden');
    if (workspaceEl) workspaceEl.classList.add('hidden');
  } else {
    errorEl.classList.add('hidden');
  }
}

/**
 * RFC-compliant CSV parser handling quoted fields, embedded commas, and escaped quotes ("")
 */
function parseCSV(text) {
  const lines = String(text || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter(line => line.trim() !== '');

  if (lines.length < 2) return { headers: [], rows: [] };

  const headers = parseCSVLine(lines[0]).map((h, i) => h || `column_${i + 1}`);
  const rawRows = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = values[idx] !== undefined ? values[idx].trim() : '';
    });
    rawRows.push(obj);
  }

  // Detect numeric columns dynamically (require >= 80% non-empty values to be finite numbers)
  const numericHeaderSet = new Set();
  headers.forEach(h => {
    let nonEmpty = 0;
    let numeric = 0;
    rawRows.forEach(row => {
      const val = row[h];
      if (val !== '' && val !== null && val !== undefined) {
        nonEmpty++;
        if (Number.isFinite(Number(val))) numeric++;
      }
    });
    if (nonEmpty > 0 && numeric / nonEmpty >= 0.8) {
      numericHeaderSet.add(h);
    }
  });

  const rows = rawRows.map(row => {
    const typed = {};
    headers.forEach(h => {
      const val = row[h];
      if (numericHeaderSet.has(h)) {
        if (val === '' || val === null || val === undefined) {
          typed[h] = null;
        } else {
          const num = Number(val);
          typed[h] = Number.isFinite(num) ? num : val;
        }
      } else {
        typed[h] = val;
      }
    });
    return typed;
  });

  return { headers, rows };
}

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Resolve schema columns dynamically for both default LifeDesk CSV and custom uploads
 */
function resolveColumns(headers, rows) {
  const lowerMap = new Map(headers.map(h => [h.toLowerCase(), h]));
  const findCol = (candidates) => {
    for (const c of candidates) {
      if (lowerMap.has(c)) return lowerMap.get(c);
    }
    return null;
  };

  const numericCols = headers.filter(h =>
    rows.some(r => typeof r[h] === 'number' && Number.isFinite(r[h]))
  );

  const amountCol =
    findCol(['amount_inr', 'amount', 'expense_amount', 'total_amount', 'price', 'cost', 'value']) ||
    numericCols[0] ||
    null;

  return {
    idCol: findCol(['record_id', 'id', 'transaction_id', 'expense_id']),
    userCol: findCol(['user_id', 'user_name', 'customer_id']),
    cityCol: findCol(['city', 'location', 'region']),
    dateCol: findCol(['expense_date', 'date', 'transaction_date', 'created_at']),
    monthCol: findCol(['month', 'year_month']),
    categoryCol: findCol(['category', 'expense_category', 'type', 'group']),
    descCol: findCol(['description', 'note', 'notes', 'title', 'item']),
    merchantCol: findCol(['merchant', 'vendor', 'payee', 'store']),
    amountCol,
    modeCol: findCol(['payment_mode', 'mode', 'payment_method', 'channel']),
    needCol: findCol(['need_type', 'need', 'classification', 'priority']),
    numericCols
  };
}

function isMissingVal(val) {
  return val === null || val === undefined || (typeof val === 'string' && val.trim() === '');
}

function getNumericVal(row, col) {
  if (!col) return 0;
  const v = row[col];
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function formatCompactINR(value) {
  const num = Number(value) || 0;
  if (num === 0) return '₹0';
  if (Math.abs(num) >= 100000) {
    const l = num / 100000;
    return `₹${Number.isInteger(l) ? l : l.toFixed(1)}L`;
  }
  if (Math.abs(num) >= 1000) {
    const k = num / 1000;
    return `₹${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `₹${Math.round(num)}`;
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatAttrLabel(key) {
  const known = {
    amount_inr: 'Transaction Amount (₹)',
    monthly_income_inr: 'Monthly Income (₹)',
    asset_purchase_price_inr: 'Asset Purchase Price (₹)',
    income_spent_pct: 'Income Spent Ratio (%)',
    days_to_due: 'Days to Due',
    warranty_period_months: 'Warranty Period (Months)',
    days_to_warranty_expiry: 'Days to Warranty Expiry',
    days_to_document_expiry: 'Days to Document Expiry'
  };
  if (known[key]) return known[key];
  return key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * Compute real data-quality metrics without fabricating results
 */
function computeAuditMetrics(rows, headers, cols) {
  const totalRows = rows.length;
  const totalCols = headers.length;
  const totalCells = totalRows * totalCols;

  let missingCells = 0;
  const missingByCol = {};
  headers.forEach(h => { missingByCol[h] = 0; });

  const rowSignatures = new Set();
  let duplicateRows = 0;

  const seenIds = new Set();
  let duplicateKeys = 0;

  let invalidAmounts = 0;
  const validAmounts = [];

  rows.forEach(row => {
    headers.forEach(h => {
      if (isMissingVal(row[h])) {
        missingCells++;
        missingByCol[h]++;
      }
    });

    const sig = JSON.stringify(headers.map(h => row[h] ?? ''));
    if (rowSignatures.has(sig)) duplicateRows++;
    else rowSignatures.add(sig);

    if (cols.idCol && !isMissingVal(row[cols.idCol])) {
      const keyVal = String(row[cols.idCol]);
      if (seenIds.has(keyVal)) duplicateKeys++;
      else seenIds.add(keyVal);
    }

    if (cols.amountCol) {
      const rawAmt = row[cols.amountCol];
      if (typeof rawAmt !== 'number' || !Number.isFinite(rawAmt) || rawAmt <= 0) {
        invalidAmounts++;
      } else {
        validAmounts.push(rawAmt);
      }
    }
  });

  const completenessPct = totalCells > 0
    ? (((totalCells - missingCells) / totalCells) * 100).toFixed(2)
    : '0.00';

  const colsWithMissing = Object.entries(missingByCol)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);

  let outlierCount = 0;
  let upperFence = null;
  if (validAmounts.length >= 4) {
    validAmounts.sort((a, b) => a - b);
    const q1 = validAmounts[Math.floor(validAmounts.length * 0.25)];
    const q3 = validAmounts[Math.floor(validAmounts.length * 0.75)];
    upperFence = q3 + 1.5 * (q3 - q1);
    outlierCount = validAmounts.filter(v => v > upperFence).length;
  }

  return {
    totalRows,
    totalCols,
    totalCells,
    missingCells,
    completenessPct,
    colsWithMissing,
    duplicateRows,
    duplicateKeys,
    invalidAmounts,
    outlierCount,
    upperFence
  };
}

function renderAllEdaViews() {
  const workspaceEl = document.getElementById('eda-workspace-content');
  if (workspaceEl && rawDataset.length > 0) {
    workspaceEl.classList.remove('hidden');
  }

  renderHeroHeader();
  renderDatasetOverview();
  renderDatasetSource();
  renderCleaningAudit();
  renderDescriptiveStats();
  renderVisualizations();
  renderFeatureEngineering();
  renderInsights();
  renderPaginationTable();
}

function renderHeroHeader() {
  const subtitleEl = document.getElementById('eda-hero-subtitle');
  const sourceBadgeEl = document.getElementById('eda-source-badge');

  if (subtitleEl) {
    subtitleEl.innerHTML = `Interactive analytics studio evaluating <strong>${rawDataset.length.toLocaleString()} records</strong> across <strong>${datasetHeaders.length} attributes</strong>—computing real-time data quality audits, descriptive statistics, and Chart.js insights.`;
  }
  if (sourceBadgeEl) {
    sourceBadgeEl.textContent = datasetMeta.isCustom
      ? `Custom CSV: ${datasetMeta.sourceName}`
      : `Dataset: ${datasetMeta.sourceName}`;
  }
}

/**
 * A. Dataset Overview Cards (6 Dynamic Metrics)
 */
function renderDatasetOverview() {
  const totalRowsEl = document.getElementById('eda-total-rows');
  const rowsCaptionEl = document.getElementById('eda-rows-caption');
  const totalColsEl = document.getElementById('eda-total-cols');
  const colsCaptionEl = document.getElementById('eda-cols-caption');
  const missingEl = document.getElementById('eda-missing-values');
  const completenessCaptionEl = document.getElementById('eda-completeness-caption');
  const dupEl = document.getElementById('eda-duplicate-records');
  const dupCaptionEl = document.getElementById('eda-duplicates-caption');
  const totalSpendEl = document.getElementById('eda-total-spend');
  const avgSpendCaptionEl = document.getElementById('eda-avg-spend-caption');
  const dateRangeEl = document.getElementById('eda-date-range');
  const dateSpanCaptionEl = document.getElementById('eda-date-span-caption');

  const audit = computeAuditMetrics(filteredDataset, datasetHeaders, activeCols);
  const isFiltered = filteredDataset.length !== rawDataset.length;

  if (totalRowsEl) totalRowsEl.textContent = filteredDataset.length.toLocaleString();
  if (rowsCaptionEl) {
    rowsCaptionEl.textContent = isFiltered
      ? `Filtered from ${rawDataset.length.toLocaleString()} total records`
      : 'Loaded dataset records';
  }

  const numCount = activeCols.numericCols?.length || 0;
  const catCount = Math.max(0, datasetHeaders.length - numCount);
  if (totalColsEl) totalColsEl.textContent = datasetHeaders.length.toLocaleString();
  if (colsCaptionEl) {
    colsCaptionEl.textContent = `${numCount} numeric • ${catCount} categorical`;
  }

  if (missingEl) missingEl.textContent = audit.missingCells.toLocaleString();
  if (completenessCaptionEl) {
    completenessCaptionEl.textContent = filteredDataset.length > 0
      ? `${audit.completenessPct}% cell completeness`
      : 'No records in current filter';
  }

  const dupCountDisplay = Math.max(audit.duplicateRows, audit.duplicateKeys);
  if (dupEl) dupEl.textContent = dupCountDisplay.toLocaleString();
  if (dupCaptionEl) {
    dupCaptionEl.textContent = activeCols.idCol
      ? `${audit.duplicateRows} exact rows • ${audit.duplicateKeys} key collisions`
      : `${audit.duplicateRows} exact duplicate rows`;
  }

  const totalSpend = filteredDataset.reduce((sum, r) => sum + getNumericVal(r, activeCols.amountCol), 0);
  const avgSpend = filteredDataset.length > 0 ? totalSpend / filteredDataset.length : 0;
  if (totalSpendEl) totalSpendEl.textContent = formatCurrency(totalSpend);
  if (avgSpendCaptionEl) {
    avgSpendCaptionEl.textContent = activeCols.amountCol
      ? `Avg ${formatCurrency(avgSpend)} per record`
      : 'No numeric amount attribute';
  }

  if (dateRangeEl && dateSpanCaptionEl) {
    const dates = activeCols.dateCol
      ? filteredDataset.map(r => r[activeCols.dateCol]).filter(v => !isMissingVal(v)).sort()
      : [];
    if (dates.length > 0) {
      dateRangeEl.textContent = `${dates[0]} to ${dates[dates.length - 1]}`;
      const months = new Set(dates.map(d => String(d).substring(0, 7)));
      dateSpanCaptionEl.textContent = `${months.size} tracked month${months.size === 1 ? '' : 's'}`;
    } else {
      dateRangeEl.textContent = 'N/A';
      dateSpanCaptionEl.textContent = 'No date column in selection';
    }
  }
}

/**
 * B. Dataset Source & Description Panel
 */
function renderDatasetSource() {
  const container = document.getElementById('eda-dataset-source-panel');
  if (!container) return;

  const uniqueCats = activeCols.categoryCol
    ? new Set(rawDataset.map(r => r[activeCols.categoryCol]).filter(v => !isMissingVal(v))).size
    : 0;
  const uniqueModes = activeCols.modeCol
    ? new Set(rawDataset.map(r => r[activeCols.modeCol]).filter(v => !isMissingVal(v))).size
    : 0;
  const uniqueUsers = activeCols.userCol
    ? new Set(rawDataset.map(r => r[activeCols.userCol]).filter(v => !isMissingVal(v))).size
    : 0;
  const uniqueCities = activeCols.cityCol
    ? new Set(rawDataset.map(r => r[activeCols.cityCol]).filter(v => !isMissingVal(v))).size
    : 0;

  const descriptionText = datasetMeta.isCustom
    ? `Client-side uploaded CSV (${escapeHtml(datasetMeta.sourceName)}, ${formatBytes(datasetMeta.fileSizeBytes)}). Analyzed completely in-memory inside your browser without modifying your personal Supabase records.`
    : `Synthetic personal finance and lifestyle operations dataset aligned with LifeDesk's 3NF relational schema—capturing daily transactions, payment modes, recurring bills, asset warranties, and document expiry tracking.`;

  const entityPills = [];
  if (uniqueCats > 0) entityPills.push(`${uniqueCats} Categories`);
  if (uniqueModes > 0) entityPills.push(`${uniqueModes} Payment Modes`);
  if (uniqueUsers > 0) entityPills.push(`${uniqueUsers} User Profiles`);
  if (uniqueCities > 0) entityPills.push(`${uniqueCities} Cities`);

  container.innerHTML = `
    <div class="eda-source-meta-grid">
      <div class="eda-source-kv">
        <span class="eda-source-k">Active Source</span>
        <strong class="eda-source-v">${escapeHtml(datasetMeta.sourceLabel)}</strong>
      </div>
      <div class="eda-source-kv">
        <span class="eda-source-k">File &amp; Footprint</span>
        <strong class="eda-source-v tabular-nums">${escapeHtml(datasetMeta.sourceName)} (${formatBytes(datasetMeta.fileSizeBytes)})</strong>
      </div>
      <div class="eda-source-kv">
        <span class="eda-source-k">Dimensions</span>
        <strong class="eda-source-v tabular-nums">${rawDataset.length.toLocaleString()} rows &times; ${datasetHeaders.length} attributes</strong>
      </div>
      <div class="eda-source-kv">
        <span class="eda-source-k">Processing Scope</span>
        <strong class="eda-source-v">Client-Side (Browser Memory)</strong>
      </div>
    </div>
    <p class="eda-source-desc">${descriptionText}</p>
    ${entityPills.length > 0 ? `
      <div class="eda-source-pills">
        ${entityPills.map(p => `<span class="profile-entity-pill">${escapeHtml(p)}</span>`).join('')}
      </div>
    ` : ''}
  `;
}

/**
 * C. Data Cleaning & Quality Workflow (Non-Fabricated Real Audit)
 */
function renderCleaningAudit() {
  const auditContainer = document.getElementById('eda-cleaning-summary');
  const statusBadge = document.getElementById('eda-quality-status-badge');
  if (!auditContainer) return;

  const audit = computeAuditMetrics(rawDataset, datasetHeaders, activeCols);
  const hasIssues = audit.missingCells > 0 || audit.duplicateRows > 0 || audit.duplicateKeys > 0 || audit.invalidAmounts > 0;

  if (statusBadge) {
    statusBadge.textContent = hasIssues ? 'Attention Flagged' : '100% Clean';
    statusBadge.className = `badge ${hasIssues ? 'badge-warning' : 'badge-success'}`;
  }

  const missingSummary = audit.colsWithMissing.length > 0
    ? `Found ${audit.missingCells} missing cell(s) across ${audit.colsWithMissing.length} attribute(s): ${audit.colsWithMissing.slice(0, 3).map(([c, n]) => `${escapeHtml(c)} (${n})`).join(', ')}${audit.colsWithMissing.length > 3 ? '...' : ''}.`
    : `Zero missing cells across all ${audit.totalCols} attributes (${audit.totalCells.toLocaleString()} total cells verified).`;

  const dupSummary = activeCols.idCol
    ? `${audit.duplicateRows} exact duplicate row(s) and ${audit.duplicateKeys} duplicate "${escapeHtml(activeCols.idCol)}" key(s) detected.`
    : `${audit.duplicateRows} exact duplicate row(s) detected across all attributes.`;

  const rangeSummary = activeCols.amountCol
    ? (audit.invalidAmounts === 0
      ? `All ${audit.totalRows.toLocaleString()} records in "${escapeHtml(activeCols.amountCol)}" contain valid positive numeric amounts.`
      : `${audit.invalidAmounts} record(s) in "${escapeHtml(activeCols.amountCol)}" have missing or non-positive values.`)
    : 'No primary currency/amount column detected for range verification.';

  const outlierSummary = audit.upperFence !== null
    ? `${audit.outlierCount} high-value record(s) exceed the IQR upper fence (${formatCurrency(audit.upperFence)}); preserved as authentic periodic commitments.`
    : 'Insufficient numeric observations to compute IQR outlier fences.';

  auditContainer.innerHTML = `
    <div class="eda-workflow-steps">
      <div class="eda-workflow-step step-done">
        <span class="eda-step-num">1</span>
        <div class="eda-step-body">
          <div class="eda-step-top">
            <strong>CSV Ingestion &amp; Schema Typing</strong>
            <span class="badge badge-success">${audit.totalRows.toLocaleString()} Rows</span>
          </div>
          <p>Parsed ${audit.totalCols} columns (${activeCols.numericCols?.length || 0} numeric, ${Math.max(0, audit.totalCols - (activeCols.numericCols?.length || 0))} categorical) with RFC-4180 quote handling.</p>
        </div>
      </div>

      <div class="eda-workflow-step ${audit.missingCells > 0 ? 'step-warn' : 'step-done'}">
        <span class="eda-step-num">2</span>
        <div class="eda-step-body">
          <div class="eda-step-top">
            <strong>Missing Value Scan</strong>
            <span class="badge ${audit.missingCells > 0 ? 'badge-warning' : 'badge-success'}">${audit.missingCells} Missing (${audit.completenessPct}%)</span>
          </div>
          <p>${missingSummary}</p>
        </div>
      </div>

      <div class="eda-workflow-step ${(audit.duplicateRows > 0 || audit.duplicateKeys > 0) ? 'step-warn' : 'step-done'}">
        <span class="eda-step-num">3</span>
        <div class="eda-step-body">
          <div class="eda-step-top">
            <strong>Duplicate Record Detection</strong>
            <span class="badge ${(audit.duplicateRows > 0 || audit.duplicateKeys > 0) ? 'badge-warning' : 'badge-success'}">${Math.max(audit.duplicateRows, audit.duplicateKeys)} Found</span>
          </div>
          <p>${dupSummary}</p>
        </div>
      </div>

      <div class="eda-workflow-step ${audit.invalidAmounts > 0 ? 'step-warn' : 'step-done'}">
        <span class="eda-step-num">4</span>
        <div class="eda-step-body">
          <div class="eda-step-top">
            <strong>Numeric &amp; Range Validation</strong>
            <span class="badge ${audit.invalidAmounts > 0 ? 'badge-warning' : 'badge-success'}">${audit.invalidAmounts} Invalid</span>
          </div>
          <p>${rangeSummary}</p>
        </div>
      </div>

      <div class="eda-workflow-step step-info">
        <span class="eda-step-num">5</span>
        <div class="eda-step-body">
          <div class="eda-step-top">
            <strong>IQR Outlier Profiling</strong>
            <span class="badge badge-info">${audit.outlierCount} Flagged</span>
          </div>
          <p>${outlierSummary}</p>
        </div>
      </div>
    </div>
  `;
}

/**
 * D. Descriptive Statistics Table (Dynamically Computed)
 */
function renderDescriptiveStats() {
  const tbody = document.getElementById('eda-stats-tbody');
  const colBadge = document.getElementById('eda-stats-col-badge');
  if (!tbody) return;

  const preferredKeys = ['amount_inr', 'monthly_income_inr', 'asset_purchase_price_inr', 'income_spent_pct'];
  const discovered = activeCols.numericCols || [];
  const orderedCols = [
    ...preferredKeys.filter(k => discovered.includes(k)),
    ...discovered.filter(k => !preferredKeys.includes(k))
  ].slice(0, 6);

  if (colBadge) {
    colBadge.textContent = `${orderedCols.length} Numeric Metric${orderedCols.length === 1 ? '' : 's'}`;
  }

  if (filteredDataset.length === 0 || orderedCols.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">No numeric observations available in the current view.</td></tr>`;
    return;
  }

  const rowsHtml = orderedCols.map(key => {
    const vals = [];
    let missing = 0;

    filteredDataset.forEach(r => {
      const v = r[key];
      if (typeof v === 'number' && Number.isFinite(v)) {
        vals.push(v);
      } else {
        missing++;
      }
    });

    if (vals.length === 0) return '';

    const count = vals.length;
    const sum = vals.reduce((a, b) => a + b, 0);
    const mean = sum / count;

    const sorted = [...vals].sort((a, b) => a - b);
    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    const median = sorted.length % 2 === 0
      ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
      : sorted[Math.floor(sorted.length / 2)];

    const variance = vals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / count;
    const stdDev = Math.sqrt(variance);

    const isCurrency = key.includes('inr') || key.includes('amount') || key.includes('price') || key.includes('cost') || key.includes('income');
    const isPct = key.includes('pct') || key.includes('percent') || key.includes('rate');
    const fmt = v => isCurrency ? formatCurrency(v) : isPct ? `${v.toFixed(2)}%` : v.toLocaleString('en-IN', { maximumFractionDigits: 2 });

    return `
      <tr>
        <td><strong>${escapeHtml(formatAttrLabel(key))}</strong></td>
        <td><span class="stat-pill stat-pill-indigo">${count.toLocaleString()}</span></td>
        <td><span class="stat-pill ${missing > 0 ? 'stat-pill-amber' : 'stat-pill-range'}">${missing.toLocaleString()}</span></td>
        <td><span class="stat-pill stat-pill-emerald">${fmt(mean)}</span></td>
        <td><span class="stat-pill stat-pill-teal">${fmt(median)}</span></td>
        <td><span class="stat-pill stat-pill-amber">${fmt(stdDev)}</span></td>
        <td><span class="stat-pill stat-pill-range">${fmt(min)}</span></td>
        <td><span class="stat-pill stat-pill-range">${fmt(max)}</span></td>
      </tr>
    `;
  }).filter(Boolean).join('');

  tbody.innerHTML = rowsHtml || `<tr><td colspan="8" class="text-center text-muted">No valid numeric data found.</td></tr>`;
}

/**
 * E. Interactive Visualizations (Chart.js)
 */
function renderVisualizations() {
  renderMonthlyTrend();
  renderCategoryBreakdown();
  renderPaymentModeChart();
  renderNeedTypeChart();
}

function showEdaChartEmpty(canvas, message) {
  const parent = canvas.parentElement;
  if (!parent) return;
  let emptyEl = parent.querySelector('.chart-empty-placeholder');
  if (!emptyEl) {
    emptyEl = document.createElement('div');
    emptyEl.className = 'chart-empty-placeholder text-center text-muted font-medium';
    emptyEl.style.cssText = 'display:flex;align-items:center;justify-content:center;height:100%;min-height:220px;padding:1rem;font-size:0.9rem;';
    parent.appendChild(emptyEl);
  }
  emptyEl.textContent = message;
  emptyEl.style.display = 'flex';
  canvas.style.display = 'none';
}

function clearEdaChartEmpty(canvas) {
  const parent = canvas.parentElement;
  const emptyEl = parent?.querySelector('.chart-empty-placeholder');
  if (emptyEl) emptyEl.style.display = 'none';
  canvas.style.display = 'block';
}

function renderMonthlyTrend() {
  const canvas = document.getElementById('eda-chart-monthly');
  const takeawayEl = document.getElementById('eda-takeaway-monthly');
  if (!canvas) return;

  if (chartMonthly) {
    chartMonthly.destroy();
    chartMonthly = null;
  }

  const monthlySums = {};
  filteredDataset.forEach(r => {
    const rawMonth = activeCols.monthCol ? r[activeCols.monthCol] : null;
    const rawDate = activeCols.dateCol ? r[activeCols.dateCol] : null;
    const m = !isMissingVal(rawMonth)
      ? String(rawMonth)
      : (!isMissingVal(rawDate) ? String(rawDate).substring(0, 7) : 'Unknown');
    if (m === 'Unknown') return;
    monthlySums[m] = (monthlySums[m] || 0) + getNumericVal(r, activeCols.amountCol);
  });

  const sortedMonths = Object.keys(monthlySums).sort();
  if (sortedMonths.length === 0) {
    showEdaChartEmpty(canvas, 'No monthly time-series data matches the current filters.');
    if (takeawayEl) takeawayEl.innerHTML = '<strong>Insight:</strong> No monthly expenditure records available for the active selection.';
    return;
  }
  clearEdaChartEmpty(canvas);

  const labels = sortedMonths;
  const data = sortedMonths.map(m => monthlySums[m]);

  const ctx = canvas.getContext('2d');
  const strokeGrad = ctx.createLinearGradient(0, 0, canvas.width || 400, 0);
  strokeGrad.addColorStop(0, '#4f46e5');
  strokeGrad.addColorStop(0.5, '#7c3aed');
  strokeGrad.addColorStop(1, '#06b6d4');

  const fillGrad = ctx.createLinearGradient(0, 0, 0, 260);
  fillGrad.addColorStop(0, 'rgba(79, 70, 229, 0.28)');
  fillGrad.addColorStop(1, 'rgba(6, 182, 212, 0.02)');

  chartMonthly = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Total Spend (₹)',
        data,
        borderColor: strokeGrad,
        backgroundColor: fillGrad,
        borderWidth: 3,
        tension: 0.35,
        fill: true,
        pointBackgroundColor: '#ffffff',
        pointBorderColor: '#4f46e5',
        pointBorderWidth: 2,
        pointRadius: 4,
        pointHoverRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 500 },
      scales: {
        y: {
          beginAtZero: true,
          border: { display: false },
          grid: { color: '#f1f5f9' },
          ticks: {
            maxTicksLimit: 6,
            callback: v => formatCompactINR(v)
          }
        },
        x: {
          border: { display: false },
          grid: { display: false },
          ticks: { maxRotation: 45, autoSkip: true }
        }
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0f172a',
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: c => ` Spend: ${formatCurrency(c.parsed.y)}`
          }
        }
      }
    }
  });

  if (takeawayEl) {
    let peakMonth = sortedMonths[0];
    let lowMonth = sortedMonths[0];
    let total = 0;
    sortedMonths.forEach(m => {
      total += monthlySums[m];
      if (monthlySums[m] > monthlySums[peakMonth]) peakMonth = m;
      if (monthlySums[m] < monthlySums[lowMonth]) lowMonth = m;
    });
    const avgMonthly = total / sortedMonths.length;
    takeawayEl.innerHTML = `<strong>Insight:</strong> Peak spending occurred in <strong>${escapeHtml(peakMonth)}</strong> (${formatCurrency(monthlySums[peakMonth])}), lowest in <strong>${escapeHtml(lowMonth)}</strong> (${formatCurrency(monthlySums[lowMonth])}), averaging <strong>${formatCurrency(avgMonthly)}/month</strong> across ${sortedMonths.length} month(s).`;
  }
}

function renderCategoryBreakdown() {
  const canvas = document.getElementById('eda-chart-category');
  const takeawayEl = document.getElementById('eda-takeaway-category');
  if (!canvas) return;

  if (chartCategory) {
    chartCategory.destroy();
    chartCategory = null;
  }

  const catSums = {};
  let total = 0;
  filteredDataset.forEach(r => {
    const c = activeCols.categoryCol && !isMissingVal(r[activeCols.categoryCol])
      ? String(r[activeCols.categoryCol])
      : 'Other';
    const val = getNumericVal(r, activeCols.amountCol);
    catSums[c] = (catSums[c] || 0) + val;
    total += val;
  });

  const sorted = Object.entries(catSums).sort((a, b) => b[1] - a[1]);
  if (sorted.length === 0 || total <= 0) {
    showEdaChartEmpty(canvas, 'No category spending data matches the current filters.');
    if (takeawayEl) takeawayEl.innerHTML = '<strong>Insight:</strong> No category distribution available for the active selection.';
    return;
  }
  clearEdaChartEmpty(canvas);

  const topSlice = sorted.slice(0, 7);
  if (sorted.length > 7) {
    const otherSum = sorted.slice(7).reduce((s, x) => s + x[1], 0);
    topSlice.push(['Other Categories', otherSum]);
  }

  const labels = topSlice.map(s => s[0]);
  const data = topSlice.map(s => s[1]);
  const palette = ['#4f46e5', '#10b981', '#f59e0b', '#f43f5e', '#06b6d4', '#8b5cf6', '#f97316', '#64748b'];

  chartCategory = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: palette.slice(0, labels.length),
        borderWidth: 2,
        borderColor: '#ffffff',
        borderRadius: 5,
        spacing: 2,
        hoverOffset: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 500 },
      cutout: '62%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, padding: 12, font: { size: 11 } }
        },
        tooltip: {
          backgroundColor: '#0f172a',
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: c => {
              const pct = total > 0 ? ((c.parsed / total) * 100).toFixed(1) : '0.0';
              return ` ${c.label}: ${formatCurrency(c.parsed)} (${pct}%)`;
            }
          }
        }
      }
    }
  });

  if (takeawayEl) {
    const topPct = total > 0 ? ((sorted[0][1] / total) * 100).toFixed(1) : '0.0';
    const secondText = sorted.length > 1
      ? `, followed by <strong>${escapeHtml(sorted[1][0])}</strong> (${((sorted[1][1] / total) * 100).toFixed(1)}%)`
      : '';
    takeawayEl.innerHTML = `<strong>Insight:</strong> <strong>${escapeHtml(sorted[0][0])}</strong> leads spending at <strong>${formatCurrency(sorted[0][1])}</strong> (${topPct}% of total)${secondText} across ${sorted.length} active categor${sorted.length === 1 ? 'y' : 'ies'}.`;
  }
}

function renderPaymentModeChart() {
  const canvas = document.getElementById('eda-chart-payment');
  const takeawayEl = document.getElementById('eda-takeaway-payment');
  if (!canvas) return;

  if (chartPayment) {
    chartPayment.destroy();
    chartPayment = null;
  }

  const modes = {};
  const modeAmounts = {};
  filteredDataset.forEach(r => {
    const m = activeCols.modeCol && !isMissingVal(r[activeCols.modeCol])
      ? String(r[activeCols.modeCol])
      : 'Unspecified';
    modes[m] = (modes[m] || 0) + 1;
    modeAmounts[m] = (modeAmounts[m] || 0) + getNumericVal(r, activeCols.amountCol);
  });

  const sorted = Object.entries(modes).sort((a, b) => b[1] - a[1]);
  if (sorted.length === 0 || filteredDataset.length === 0) {
    showEdaChartEmpty(canvas, 'No payment channel data matches the current filters.');
    if (takeawayEl) takeawayEl.innerHTML = '<strong>Insight:</strong> No payment mode records available for the active selection.';
    return;
  }
  clearEdaChartEmpty(canvas);

  const labels = sorted.map(s => s[0]);
  const data = sorted.map(s => s[1]);
  const totalTx = filteredDataset.length;
  const jewelColors = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#94a3b8'];

  chartPayment = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Transactions',
        data,
        backgroundColor: jewelColors.slice(0, labels.length),
        borderRadius: 7,
        barPercentage: 0.65
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 500 },
      scales: {
        x: {
          beginAtZero: true,
          border: { display: false },
          grid: { color: '#f1f5f9' }
        },
        y: {
          border: { display: false },
          grid: { display: false }
        }
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0f172a',
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: c => {
              const pct = ((c.parsed.x / totalTx) * 100).toFixed(1);
              const vol = modeAmounts[c.label] || 0;
              return ` ${c.parsed.x} txns (${pct}%) • ${formatCurrency(vol)}`;
            }
          }
        }
      }
    }
  });

  if (takeawayEl) {
    const topPct = ((sorted[0][1] / totalTx) * 100).toFixed(1);
    const topVol = modeAmounts[sorted[0][0]] || 0;
    takeawayEl.innerHTML = `<strong>Insight:</strong> <strong>${escapeHtml(sorted[0][0])}</strong> handles the highest volume with <strong>${sorted[0][1].toLocaleString()}</strong> transactions (${topPct}% share, totaling ${formatCurrency(topVol)}).`;
  }
}

function renderNeedTypeChart() {
  const canvas = document.getElementById('eda-chart-need');
  const healthPanel = document.getElementById('eda-need-health-panel');
  const takeawayEl = document.getElementById('eda-takeaway-need');
  if (!canvas) return;

  if (chartNeed) {
    chartNeed.destroy();
    chartNeed = null;
  }

  const needs = {};
  const needCounts = {};
  let total = 0;
  filteredDataset.forEach(r => {
    const n = activeCols.needCol && !isMissingVal(r[activeCols.needCol])
      ? String(r[activeCols.needCol])
      : 'Unclassified';
    const amt = getNumericVal(r, activeCols.amountCol);
    needs[n] = (needs[n] || 0) + amt;
    needCounts[n] = (needCounts[n] || 0) + 1;
    total += amt;
  });

  const labels = Object.keys(needs);
  if (labels.length === 0 || filteredDataset.length === 0) {
    showEdaChartEmpty(canvas, 'No need classification data matches the current filters.');
    if (healthPanel) {
      healthPanel.innerHTML = `<div class="empty-state" style="padding:1.5rem;"><div class="empty-state-title">No classification data</div><div class="empty-state-text" style="margin-bottom:0;">Adjust filters to inspect Essential vs. Non-Essential spending.</div></div>`;
    }
    if (takeawayEl) takeawayEl.innerHTML = '<strong>Insight:</strong> No need classification records available for the active selection.';
    return;
  }
  clearEdaChartEmpty(canvas);

  const data = Object.values(needs);
  const colors = labels.map(l => l === 'Essential' ? '#10b981' : l === 'Non-Essential' ? '#f43f5e' : '#64748b');

  chartNeed = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: colors,
        borderWidth: 2,
        borderColor: '#ffffff',
        borderRadius: 6,
        spacing: 3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 500 },
      cutout: '64%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, padding: 14 }
        },
        tooltip: {
          backgroundColor: '#0f172a',
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: ctx => {
              const pct = total > 0 ? ((ctx.parsed / total) * 100).toFixed(1) : '0.0';
              return ` ${ctx.label}: ${formatCurrency(ctx.parsed)} (${pct}%)`;
            }
          }
        }
      }
    }
  });

  const essentialAmt = needs['Essential'] || 0;
  const nonEssentialAmt = needs['Non-Essential'] || 0;
  const essPct = total > 0 ? ((essentialAmt / total) * 100).toFixed(1) : '0.0';
  const nonEssPct = total > 0 ? ((nonEssentialAmt / total) * 100).toFixed(1) : '0.0';

  if (healthPanel) {
    healthPanel.innerHTML = `
      <div class="health-tier-box">
        <div class="health-tier-top">
          <span><strong>Essential Needs</strong> (${(needCounts['Essential'] || 0).toLocaleString()} txns)</span>
          <strong class="text-success tabular-nums">${formatCurrency(essentialAmt)} (${essPct}%)</strong>
        </div>
        <div class="health-bar-track"><div class="health-bar-emerald" style="width: ${essPct}%;"></div></div>
        <span class="text-muted" style="font-size: 0.77rem;">Core obligations such as Rent, Groceries, Utilities, Insurance, Maintenance, and Education.</span>
      </div>
      <div class="health-tier-box">
        <div class="health-tier-top">
          <span><strong>Non-Essential / Discretionary</strong> (${(needCounts['Non-Essential'] || 0).toLocaleString()} txns)</span>
          <strong class="text-danger tabular-nums">${formatCurrency(nonEssentialAmt)} (${nonEssPct}%)</strong>
        </div>
        <div class="health-bar-track"><div class="health-bar-rose" style="width: ${nonEssPct}%;"></div></div>
        <span class="text-muted" style="font-size: 0.77rem;">Discretionary lifestyle categories such as Dining Out, Entertainment, and non-core Shopping.</span>
      </div>
    `;
  }

  if (takeawayEl) {
    if (essentialAmt === 0 && nonEssentialAmt === 0) {
      const topEntry = Object.entries(needs).sort((a, b) => b[1] - a[1])[0];
      takeawayEl.innerHTML = `<strong>Insight:</strong> Primary classification is <strong>${escapeHtml(topEntry[0])}</strong> accounting for <strong>${formatCurrency(topEntry[1])}</strong> across ${filteredDataset.length.toLocaleString()} records.`;
    } else {
      const balanceNote = Number(nonEssPct) <= 30
        ? 'within the 30% discretionary guideline'
        : 'above the 30% discretionary guideline';
      takeawayEl.innerHTML = `<strong>Insight:</strong> Essential commitments account for <strong>${essPct}%</strong> (${formatCurrency(essentialAmt)}) while discretionary outflow is <strong>${nonEssPct}%</strong> (${formatCurrency(nonEssentialAmt)}), ${balanceNote}.`;
    }
  }
}

/**
 * F. Feature Engineering & Schema Signals Panel
 */
function renderFeatureEngineering() {
  const container = document.getElementById('eda-feature-engineering');
  if (!container) return;

  const features = [
    {
      name: 'month & weekday',
      present: datasetHeaders.includes('month') || datasetHeaders.includes('weekday'),
      desc: 'Temporal features extracted from transaction dates to track monthly spending curves and weekend spikes.'
    },
    {
      name: 'income_spent_pct',
      present: datasetHeaders.includes('income_spent_pct'),
      desc: 'Normalized expenditure ratio (amount_inr / monthly_income_inr × 100) comparing transaction burden to income.'
    },
    {
      name: 'days_to_due',
      present: datasetHeaders.includes('days_to_due'),
      desc: 'Elapsed countdown between expense_date and due_date powering bill urgency prioritization.'
    },
    {
      name: 'warranty_status',
      present: datasetHeaders.includes('warranty_status'),
      desc: 'Derived asset lifecycle state (Active, Expiring Soon, Expired) computed from warranty_end_date.'
    }
  ];

  const activeFeatures = features.filter(f => f.present);
  const displayList = activeFeatures.length > 0 ? activeFeatures : datasetHeaders.slice(0, 4).map(h => ({
    name: h,
    desc: `Detected dataset attribute (${activeCols.numericCols?.includes(h) ? 'Numeric' : 'Categorical'}) profiled dynamically.`
  }));

  container.innerHTML = `
    <div class="feature-engineering-grid">
      ${displayList.map(f => `
        <div class="feature-item">
          <span class="feature-name"><code>${escapeHtml(f.name)}</code></span>
          <span class="feature-desc">${escapeHtml(f.desc)}</span>
        </div>
      `).join('')}
    </div>
  `;
}

/**
 * G. Dynamic Key Findings
 */
function renderInsights() {
  const container = document.getElementById('eda-insights-container');
  if (!container) return;

  if (filteredDataset.length === 0) {
    container.innerHTML = `<p class="text-muted" style="font-size: 0.9rem;">No records match the active filter. Reset filters to compute analytical findings.</p>`;
    return;
  }

  const totalSpend = filteredDataset.reduce((s, r) => s + getNumericVal(r, activeCols.amountCol), 0);
  const avgAmount = totalSpend / filteredDataset.length;

  const catMap = {};
  filteredDataset.forEach(r => {
    const c = activeCols.categoryCol && !isMissingVal(r[activeCols.categoryCol]) ? r[activeCols.categoryCol] : 'Uncategorized';
    catMap[c] = (catMap[c] || 0) + getNumericVal(r, activeCols.amountCol);
  });
  const topCat = Object.entries(catMap).sort((a, b) => b[1] - a[1])[0] || ['None', 0];
  const topCatPct = totalSpend > 0 ? ((topCat[1] / totalSpend) * 100).toFixed(1) : '0.0';

  const modeMap = {};
  filteredDataset.forEach(r => {
    const m = activeCols.modeCol && !isMissingVal(r[activeCols.modeCol]) ? r[activeCols.modeCol] : 'Unspecified';
    modeMap[m] = (modeMap[m] || 0) + 1;
  });
  const topMode = Object.entries(modeMap).sort((a, b) => b[1] - a[1])[0] || ['None', 0];
  const topModePct = ((topMode[1] / filteredDataset.length) * 100).toFixed(1);

  const essentialSum = filteredDataset
    .filter(r => activeCols.needCol && r[activeCols.needCol] === 'Essential')
    .reduce((s, r) => s + getNumericVal(r, activeCols.amountCol), 0);
  const essentialPct = totalSpend > 0 ? ((essentialSum / totalSpend) * 100).toFixed(1) : '0.0';

  const audit = computeAuditMetrics(filteredDataset, datasetHeaders, activeCols);

  container.innerHTML = `
    <ul class="insights-list">
      <li><strong>Dominant Category:</strong> <code>${escapeHtml(topCat[0])}</code> accounts for <strong>${formatCurrency(topCat[1])}</strong> (${topCatPct}% of active spend).</li>
      <li><strong>Preferred Payment Mode:</strong> <code>${escapeHtml(topMode[0])}</code> represents <strong>${topModePct}%</strong> of active transactions (${topMode[1].toLocaleString()} records).</li>
      <li><strong>Essential Share:</strong> Essential transactions total <strong>${formatCurrency(essentialSum)}</strong> (${essentialPct}% of active spend).</li>
      <li><strong>Average Ticket &amp; Completeness:</strong> Mean value is <strong>${formatCurrency(avgAmount)}</strong> across ${filteredDataset.length.toLocaleString()} records with <strong>${audit.completenessPct}%</strong> cell completeness.</li>
    </ul>
  `;
}

/**
 * H. Dataset Preview Table with Search, Filters & Pagination
 */
function populateFilterDropdowns() {
  const catFilter = document.getElementById('eda-filter-category');
  const needFilter = document.getElementById('eda-filter-need');
  const modeFilter = document.getElementById('eda-filter-mode');

  if (catFilter) {
    const categories = activeCols.categoryCol
      ? Array.from(new Set(rawDataset.map(r => r[activeCols.categoryCol]).filter(v => !isMissingVal(v)))).sort()
      : [];
    catFilter.innerHTML = `<option value="all">All Categories (${categories.length})</option>` +
      categories.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  }

  if (needFilter) {
    const needs = activeCols.needCol
      ? Array.from(new Set(rawDataset.map(r => r[activeCols.needCol]).filter(v => !isMissingVal(v)))).sort()
      : [];
    needFilter.innerHTML = `<option value="all">All Need Tiers (${needs.length})</option>` +
      needs.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
  }

  if (modeFilter) {
    const modes = activeCols.modeCol
      ? Array.from(new Set(rawDataset.map(r => r[activeCols.modeCol]).filter(v => !isMissingVal(v)))).sort()
      : [];
    modeFilter.innerHTML = `<option value="all">All Modes (${modes.length})</option>` +
      modes.map(m => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
  }
}

function resetFilterControls() {
  const searchInput = document.getElementById('eda-search');
  const catFilter = document.getElementById('eda-filter-category');
  const needFilter = document.getElementById('eda-filter-need');
  const modeFilter = document.getElementById('eda-filter-mode');

  if (searchInput) searchInput.value = '';
  if (catFilter) catFilter.value = 'all';
  if (needFilter) needFilter.value = 'all';
  if (modeFilter) modeFilter.value = 'all';
}

function applyEdaFilters() {
  const q = (document.getElementById('eda-search')?.value || '').toLowerCase().trim();
  const selectedCat = document.getElementById('eda-filter-category')?.value || 'all';
  const selectedNeed = document.getElementById('eda-filter-need')?.value || 'all';
  const selectedMode = document.getElementById('eda-filter-mode')?.value || 'all';

  filteredDataset = rawDataset.filter(r => {
    const matchCat = selectedCat === 'all' || (activeCols.categoryCol && r[activeCols.categoryCol] === selectedCat);
    const matchNeed = selectedNeed === 'all' || (activeCols.needCol && r[activeCols.needCol] === selectedNeed);
    const matchMode = selectedMode === 'all' || (activeCols.modeCol && r[activeCols.modeCol] === selectedMode);

    if (!matchCat || !matchNeed || !matchMode) return false;
    if (!q) return true;

    const searchFields = [
      activeCols.idCol ? r[activeCols.idCol] : null,
      activeCols.descCol ? r[activeCols.descCol] : null,
      activeCols.categoryCol ? r[activeCols.categoryCol] : null,
      activeCols.merchantCol ? r[activeCols.merchantCol] : null,
      activeCols.modeCol ? r[activeCols.modeCol] : null,
      activeCols.cityCol ? r[activeCols.cityCol] : null,
      activeCols.dateCol ? r[activeCols.dateCol] : null
    ];

    return searchFields.some(val => !isMissingVal(val) && String(val).toLowerCase().includes(q));
  });

  currentPage = 1;
  updateAllEdaComponents();
}

function renderPaginationTable() {
  const tbody = document.getElementById('eda-table-body');
  const emptyState = document.getElementById('eda-table-empty-state');
  const pageIndicator = document.getElementById('eda-page-info');
  const countIndicator = document.getElementById('eda-showing-count');
  const countBadge = document.getElementById('eda-browser-count-badge');
  if (!tbody) return;

  const total = filteredDataset.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (currentPage > totalPages) currentPage = totalPages;

  const start = (currentPage - 1) * pageSize;
  const pageRows = filteredDataset.slice(start, start + pageSize);

  if (countBadge) {
    countBadge.textContent = `${total.toLocaleString()} Record${total === 1 ? '' : 's'}`;
  }

  if (pageRows.length === 0) {
    tbody.innerHTML = '';
    if (emptyState) emptyState.classList.remove('hidden');
  } else {
    if (emptyState) emptyState.classList.add('hidden');
    tbody.innerHTML = pageRows.map((r, idx) => {
      const idVal = activeCols.idCol && !isMissingVal(r[activeCols.idCol]) ? r[activeCols.idCol] : `#${start + idx + 1}`;
      const dateVal = activeCols.dateCol && !isMissingVal(r[activeCols.dateCol]) ? r[activeCols.dateCol] : '—';
      const catVal = activeCols.categoryCol && !isMissingVal(r[activeCols.categoryCol]) ? r[activeCols.categoryCol] : 'General';
      const descVal = activeCols.descCol && !isMissingVal(r[activeCols.descCol]) ? r[activeCols.descCol] : '—';
      const merchVal = activeCols.merchantCol && !isMissingVal(r[activeCols.merchantCol]) ? r[activeCols.merchantCol] : '';
      const modeVal = activeCols.modeCol && !isMissingVal(r[activeCols.modeCol]) ? r[activeCols.modeCol] : '—';
      const amtVal = getNumericVal(r, activeCols.amountCol);
      const needVal = activeCols.needCol && !isMissingVal(r[activeCols.needCol]) ? r[activeCols.needCol] : 'Unclassified';

      const needBadgeClass = needVal === 'Essential'
        ? 'badge-success'
        : needVal === 'Non-Essential'
          ? 'badge-warning'
          : 'badge-neutral';

      return `
        <tr>
          <td><code>${escapeHtml(idVal)}</code></td>
          <td><strong>${escapeHtml(dateVal)}</strong></td>
          <td><span class="badge badge-info">${escapeHtml(catVal)}</span></td>
          <td>
            <div class="eda-cell-desc">${escapeHtml(descVal)}</div>
            ${merchVal ? `<div class="eda-cell-sub">${escapeHtml(merchVal)}</div>` : ''}
          </td>
          <td><span class="badge badge-neutral">${escapeHtml(modeVal)}</span></td>
          <td class="font-semibold text-right tabular-nums">${formatCurrency(amtVal)}</td>
          <td><span class="badge ${needBadgeClass}">${escapeHtml(needVal)}</span></td>
        </tr>
      `;
    }).join('');
  }

  if (pageIndicator) pageIndicator.textContent = `Page ${currentPage} of ${totalPages}`;
  if (countIndicator) {
    if (total === 0) {
      countIndicator.textContent = 'Showing 0 records';
    } else {
      const from = start + 1;
      const to = start + pageRows.length;
      countIndicator.textContent = `Showing ${from.toLocaleString()}–${to.toLocaleString()} of ${total.toLocaleString()} records`;
    }
  }

  const prevBtn = document.getElementById('eda-prev-page');
  const nextBtn = document.getElementById('eda-next-page');
  if (prevBtn) prevBtn.disabled = currentPage <= 1;
  if (nextBtn) nextBtn.disabled = currentPage >= totalPages;
}

/**
 * Bind EDA Lab event controls once
 */
function setupEdaControls() {
  if (controlsBound) return;
  controlsBound = true;

  const searchInput = document.getElementById('eda-search');
  const catFilter = document.getElementById('eda-filter-category');
  const needFilter = document.getElementById('eda-filter-need');
  const modeFilter = document.getElementById('eda-filter-mode');
  const pageSizeSelect = document.getElementById('eda-page-size');
  const resetFiltersBtn = document.getElementById('btn-eda-reset-filters');
  const emptyResetBtn = document.getElementById('btn-eda-empty-reset');
  const retryLoadBtn = document.getElementById('btn-eda-retry-load');
  const resetDatasetBtn = document.getElementById('btn-eda-reset-dataset');

  if (searchInput) searchInput.addEventListener('input', applyEdaFilters);
  if (catFilter) catFilter.addEventListener('change', applyEdaFilters);
  if (needFilter) needFilter.addEventListener('change', applyEdaFilters);
  if (modeFilter) modeFilter.addEventListener('change', applyEdaFilters);

  if (pageSizeSelect) {
    pageSizeSelect.addEventListener('change', () => {
      const val = parseInt(pageSizeSelect.value, 10);
      pageSize = Number.isFinite(val) && val > 0 ? val : 12;
      currentPage = 1;
      renderPaginationTable();
    });
  }

  const handleResetFilters = () => {
    resetFilterControls();
    filteredDataset = [...rawDataset];
    currentPage = 1;
    updateAllEdaComponents();
  };

  if (resetFiltersBtn) resetFiltersBtn.addEventListener('click', handleResetFilters);
  if (emptyResetBtn) emptyResetBtn.addEventListener('click', handleResetFilters);
  if (retryLoadBtn) retryLoadBtn.addEventListener('click', loadDefaultDataset);
  if (resetDatasetBtn) {
    resetDatasetBtn.addEventListener('click', () => {
      loadDefaultDataset();
      showToast('Restored built-in LifeDesk dataset', 'info');
    });
  }

  const prevBtn = document.getElementById('eda-prev-page');
  const nextBtn = document.getElementById('eda-next-page');

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      if (currentPage > 1) {
        currentPage--;
        renderPaginationTable();
      }
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      const totalPages = Math.max(1, Math.ceil(filteredDataset.length / pageSize));
      if (currentPage < totalPages) {
        currentPage++;
        renderPaginationTable();
      }
    });
  }

  const downloadBtn = document.getElementById('btn-eda-download-csv');
  if (downloadBtn) {
    downloadBtn.addEventListener('click', downloadDatasetAsCSV);
  }

  const uploadInput = document.getElementById('eda-csv-upload-input');
  if (uploadInput) {
    uploadInput.addEventListener('change', handleCustomCsvUpload);
  }

  const dropzone = document.getElementById('eda-upload-dropzone');
  if (dropzone && uploadInput) {
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('drag-over');
    });
    dropzone.addEventListener('dragleave', () => {
      dropzone.classList.remove('drag-over');
    });
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('drag-over');
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        handleCustomCsvUpload({ target: { files: [file] } });
      }
    });
  }

  // Non-destructive real data quality audit button
  const cleanTestBtn = document.getElementById('btn-eda-simulate-clean');
  const auditLiveBadge = document.getElementById('eda-audit-live-badge');
  if (cleanTestBtn) {
    cleanTestBtn.addEventListener('click', () => {
      if (rawDataset.length === 0) {
        showToast('No dataset loaded to audit.', 'warning');
        return;
      }

      const workingCopy = JSON.parse(JSON.stringify(rawDataset));
      const audit = computeAuditMetrics(workingCopy, datasetHeaders, activeCols);
      renderCleaningAudit();

      const dupTotal = Math.max(audit.duplicateRows, audit.duplicateKeys);
      const summary = `${audit.totalRows.toLocaleString()} rows audited: ${audit.missingCells} missing cells (${audit.completenessPct}% complete), ${dupTotal} duplicate(s), ${audit.outlierCount} IQR outlier(s).`;

      if (auditLiveBadge) {
        auditLiveBadge.classList.remove('hidden');
        auditLiveBadge.textContent = dupTotal === 0 && audit.invalidAmounts === 0
          ? `✓ ${audit.totalRows.toLocaleString()} Verified`
          : `⚠ ${dupTotal + audit.invalidAmounts} Flagged`;
      }

      showToast(summary, dupTotal === 0 && audit.invalidAmounts === 0 ? 'success' : 'warning', 5000);
    });
  }
}

function updateAllEdaComponents() {
  renderDatasetOverview();
  renderDescriptiveStats();
  renderVisualizations();
  renderInsights();
  renderPaginationTable();
}

/**
 * Download active dataset (or filtered slice) as CSV
 */
function downloadDatasetAsCSV() {
  const exportRows = filteredDataset.length > 0 ? filteredDataset : rawDataset;
  if (exportRows.length === 0) {
    showToast('No records available to export.', 'warning');
    return;
  }

  const headers = datasetHeaders.length > 0 ? datasetHeaders : Object.keys(exportRows[0]);
  const csvRows = [headers.map(csvEscape).join(',')];

  exportRows.forEach(row => {
    const values = headers.map(h => csvEscape(row[h]));
    csvRows.push(values.join(','));
  });

  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  const baseName = datasetMeta.sourceName.replace(/\.csv$/i, '') || 'lifedesk_dataset';
  link.setAttribute('download', `${baseName}_export.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  showToast(`Exported ${exportRows.length.toLocaleString()} records to CSV`, 'success');
}

function csvEscape(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Handle Custom CSV Upload (In-browser analysis only)
 */
function handleCustomCsvUpload(e) {
  const file = e.target.files?.[0];
  if (!file) return;

  if (!file.name.toLowerCase().endsWith('.csv')) {
    showToast('Please select a valid .csv file.', 'error');
    return;
  }

  setEdaLoading(true);
  setEdaError(null);

  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      const text = event.target?.result;
      const parsed = parseCSV(text);
      if (parsed.rows.length === 0) {
        setEdaLoading(false);
        showToast('The uploaded CSV file contains no valid data rows.', 'error');
        return;
      }

      rawDataset = parsed.rows;
      datasetHeaders = parsed.headers;
      activeCols = resolveColumns(datasetHeaders, rawDataset);
      filteredDataset = [...rawDataset];
      currentPage = 1;

      datasetMeta = {
        sourceName: file.name,
        sourceLabel: `Custom Uploaded CSV (${file.name})`,
        isCustom: true,
        fileSizeBytes: file.size,
        loadedAt: new Date()
      };

      const resetDatasetBtn = document.getElementById('btn-eda-reset-dataset');
      if (resetDatasetBtn) resetDatasetBtn.classList.remove('hidden');

      const auditBadge = document.getElementById('eda-audit-live-badge');
      if (auditBadge) auditBadge.classList.add('hidden');

      populateFilterDropdowns();
      resetFilterControls();
      renderAllEdaViews();
      showToast(`Loaded ${parsed.rows.length.toLocaleString()} rows from ${file.name}`, 'success', 5000);
    } catch (err) {
      console.error('Custom CSV error:', err);
      setEdaError('Error parsing custom CSV: ' + err.message);
      showToast('Error parsing custom CSV: ' + err.message, 'error');
    } finally {
      setEdaLoading(false);
    }
  };
  reader.onerror = () => {
    setEdaLoading(false);
    setEdaError('Failed to read the selected CSV file.');
    showToast('Failed to read the selected CSV file.', 'error');
  };
  reader.readAsText(file);
}
