/**
 * LifeDesk - Expenses & Income Module
 * Full CRUD, filtering, searching, and Supabase database integration
 * Aligned with database schema: expense_id (PK), user_id, amount, type, category, expense_date, payment_mode, note
 */
import { supabase, isConfigured } from '../config/supabase.js';
import { getCurrentUser } from '../auth/authService.js';
import { isDemoMode, getDemoData, addDemoExpense, updateDemoExpense, deleteDemoExpense } from './demoData.js';
import { formatCurrency, formatDate, escapeHtml } from '../utils/formatters.js';
import { showToast, openModal, closeModal, setButtonLoading, showFormError, clearFormError } from '../utils/dom.js';

let expensesCache = [];
let onDataChangedCallback = null;

export function setOnExpensesChanged(callback) {
  onDataChangedCallback = callback;
}

export async function fetchExpenses() {
  if (isDemoMode()) {
    expensesCache = getDemoData().expenses || [];
    renderExpensesTable(expensesCache);
    if (onDataChangedCallback) onDataChangedCallback(expensesCache);
    return expensesCache;
  }

  const user = getCurrentUser();
  if (!user || !isConfigured || !supabase) {
    expensesCache = [];
    renderExpensesTable([]);
    return [];
  }

  try {
    const { data, error } = await supabase
      .from('expenses')
      .select('*')
      .eq('user_id', user.id)
      .order('expense_date', { ascending: false });

    if (error) throw error;
    expensesCache = data || [];
    renderExpensesTable(expensesCache);
    if (onDataChangedCallback) onDataChangedCallback(expensesCache);
    return expensesCache;
  } catch (err) {
    console.error('Error fetching expenses:', err);
    showToast('Failed to load expenses: ' + err.message, 'error');
    return [];
  }
}

export function getCachedExpenses() {
  return expensesCache;
}

export function renderExpensesTable(list) {
  const tbody = document.getElementById('expenses-table-body');
  const emptyState = document.getElementById('expenses-empty-state');
  const totalAmountEl = document.getElementById('expenses-total-amount');

  if (!tbody) return;

  if (!list || list.length === 0) {
    tbody.innerHTML = '';
    if (emptyState) emptyState.classList.remove('hidden');
    if (totalAmountEl) totalAmountEl.textContent = formatCurrency(0);
    return;
  }

  if (emptyState) emptyState.classList.add('hidden');

  let totalExpense = 0;
  let totalIncome = 0;

  tbody.innerHTML = list.map(item => {
    const isIncome = item.type === 'Income';
    const amountNum = Number(item.amount) || 0;
    if (isIncome) totalIncome += amountNum;
    else totalExpense += amountNum;

    const recordId = item.expense_id || item.id;

    return `
      <tr>
        <td><strong>${formatDate(item.expense_date)}</strong></td>
        <td>
          <span class="badge ${isIncome ? 'badge-success' : 'badge-neutral'}">
            ${isIncome ? 'Income' : 'Expense'}
          </span>
        </td>
        <td>${escapeHtml(item.category || 'General')}</td>
        <td>${escapeHtml(item.note || '—')}</td>
        <td><span class="badge badge-info">${escapeHtml(item.payment_mode || 'UPI')}</span></td>
        <td class="text-right ${isIncome ? 'text-success font-semibold' : 'font-semibold'}">
          ${isIncome ? '+' : '-'}${formatCurrency(item.amount)}
        </td>
        <td class="text-right">
          <button class="btn btn-sm btn-secondary btn-edit-expense" data-id="${recordId}" title="Edit">✏️</button>
          <button class="btn btn-sm btn-danger btn-delete-expense" data-id="${recordId}" title="Delete">🗑️</button>
        </td>
      </tr>
    `;
  }).join('');

  if (totalAmountEl) {
    totalAmountEl.textContent = `Spent: ${formatCurrency(totalExpense)} | Income: ${formatCurrency(totalIncome)}`;
  }

  bindExpenseRowActions();
}

function bindExpenseRowActions() {
  document.querySelectorAll('.btn-edit-expense').forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.id;
      const item = expensesCache.find(x => String(x.expense_id || x.id) === String(id));
      if (item) openExpenseModal(item);
    };
  });

  document.querySelectorAll('.btn-delete-expense').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.id;
      if (confirm('Are you sure you want to delete this expense record?')) {
        await deleteExpense(id);
      }
    };
  });
}

export function openExpenseModal(item = null) {
  const form = document.getElementById('expense-form');
  const title = document.getElementById('expense-modal-title');
  if (!form) return;

  clearFormError(form);
  form.reset();

  const amountInput = document.getElementById('expense-amount');
  if (amountInput) {
    amountInput.step = '1';
  }

  if (item) {
    title.textContent = 'Edit Record';
    document.getElementById('expense-id').value = item.expense_id || item.id || '';
    if (amountInput) {
      amountInput.value = item.amount !== null && item.amount !== undefined ? String(item.amount) : '';
    }
    document.getElementById('expense-type').value = item.type || 'Expense';
    document.getElementById('expense-category').value = item.category || 'Other';
    document.getElementById('expense-date').value = item.expense_date || '';
    document.getElementById('expense-payment-mode').value = item.payment_mode || 'UPI';
    document.getElementById('expense-note').value = item.note || '';
  } else {
    title.textContent = 'Add Expense / Income';
    document.getElementById('expense-id').value = '';
    if (amountInput) {
      amountInput.value = '';
    }
    document.getElementById('expense-type').value = 'Expense';
    document.getElementById('expense-payment-mode').value = 'UPI';
    document.getElementById('expense-date').value = new Date().toISOString().split('T')[0];
  }

  openModal('modal-expense');
}

export async function saveExpense(formData) {
  if (isDemoMode()) {
    const id = formData.id;
    const payload = {
      amount: parseFloat(formData.amount),
      type: formData.type || 'Expense',
      category: formData.category,
      expense_date: formData.expense_date,
      payment_mode: formData.payment_mode || 'UPI',
      note: formData.note
    };

    if (id) {
      updateDemoExpense({ expense_id: id, ...payload });
      showToast('Demo record updated (Demo Mode)', 'info');
    } else {
      addDemoExpense(payload);
      showToast('Demo record added (Demo Mode)', 'info');
    }
    await fetchExpenses();
    return;
  }

  const user = getCurrentUser();
  if (!user) throw new Error('You must be signed in to save records.');

  const id = formData.id;
  const payload = {
    user_id: user.id,
    amount: parseFloat(formData.amount),
    type: formData.type || 'Expense',
    category: formData.category,
    expense_date: formData.expense_date,
    payment_mode: formData.payment_mode || 'UPI',
    note: formData.note
  };

  if (id) {
    const { error } = await supabase
      .from('expenses')
      .update(payload)
      .eq('expense_id', id)
      .eq('user_id', user.id);
    if (error) throw error;
    showToast('Record updated successfully', 'success');
  } else {
    const { error } = await supabase
      .from('expenses')
      .insert([payload]);
    if (error) throw error;
    showToast('Record added successfully', 'success');
  }

  await fetchExpenses();
}

export async function deleteExpense(id) {
  if (isDemoMode()) {
    deleteDemoExpense(id);
    showToast('Demo record removed (Demo Mode)', 'info');
    await fetchExpenses();
    return;
  }

  const user = getCurrentUser();
  if (!user) return;

  try {
    const { error } = await supabase
      .from('expenses')
      .delete()
      .eq('expense_id', id)
      .eq('user_id', user.id);

    if (error) throw error;
    showToast('Record removed', 'info');
    await fetchExpenses();
  } catch (err) {
    console.error('Delete expense error:', err);
    showToast('Failed to delete: ' + err.message, 'error');
  }
}

export function setupExpensesUI() {
  const btnAdd = document.getElementById('btn-add-expense');
  if (btnAdd) {
    btnAdd.addEventListener('click', () => openExpenseModal());
  }

  const form = document.getElementById('expense-form');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearFormError(form);
      const submitBtn = form.querySelector('button[type="submit"]');

      const formData = {
        id: document.getElementById('expense-id').value,
        amount: document.getElementById('expense-amount').value,
        type: document.getElementById('expense-type').value,
        category: document.getElementById('expense-category').value.trim(),
        expense_date: document.getElementById('expense-date').value,
        payment_mode: document.getElementById('expense-payment-mode').value,
        note: document.getElementById('expense-note').value.trim()
      };

      const parsedAmount = parseFloat(formData.amount);
      if (!formData.amount || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        showFormError(form, 'Please enter a valid amount greater than 0.');
        return;
      }
      if (!formData.category) {
        showFormError(form, 'Please select or enter a category.');
        return;
      }
      if (!formData.expense_date) {
        showFormError(form, 'Please choose a date.');
        return;
      }

      setButtonLoading(submitBtn, true, 'Saving...');
      try {
        await saveExpense(formData);
        closeModal('modal-expense');
      } catch (err) {
        showFormError(form, err.message || 'Failed to save expense.');
      } finally {
        setButtonLoading(submitBtn, false);
      }
    });
  }

  // Filter & Search
  const searchInput = document.getElementById('expenses-search');
  const categoryFilter = document.getElementById('expenses-filter-category');

  function applyFilter() {
    const query = (searchInput?.value || '').toLowerCase().trim();
    const cat = categoryFilter?.value || 'all';

    const filtered = expensesCache.filter(item => {
      const matchQuery = !query || 
        (item.note && item.note.toLowerCase().includes(query)) ||
        (item.category && item.category.toLowerCase().includes(query)) ||
        (item.payment_mode && item.payment_mode.toLowerCase().includes(query));
      
      const matchCat = cat === 'all' || item.category === cat;
      return matchQuery && matchCat;
    });

    renderExpensesTable(filtered);
  }

  if (searchInput) searchInput.addEventListener('input', applyFilter);
  if (categoryFilter) categoryFilter.addEventListener('change', applyFilter);
}
