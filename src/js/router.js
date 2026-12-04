/**
 * LifeDesk - View Router
 * Handles navigation between modules without full page reloads
 * and manages collapsible mobile sidebar drawer state.
 */
import { setInteractiveHeadingText } from './utils/textRepel.js';

let activeView = 'dashboard';
const viewListeners = [];

export function onViewChange(callback) {
  viewListeners.push(callback);
}

function setMobileSidebarState(isOpen) {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const mobileBtn = document.getElementById('mobile-menu-toggle');

  if (!sidebar) return;

  sidebar.classList.toggle('open', isOpen);
  if (backdrop) backdrop.classList.toggle('active', isOpen);
  document.body.classList.toggle('sidebar-open', isOpen);

  if (mobileBtn) {
    mobileBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    mobileBtn.classList.toggle('is-active', isOpen);
  }
}

export function closeMobileSidebar() {
  setMobileSidebarState(false);
}

export function openMobileSidebar() {
  setMobileSidebarState(true);
}

export function navigateTo(viewName) {
  const views = document.querySelectorAll('.view-section');
  const navLinks = document.querySelectorAll('.sidebar-nav .nav-link');
  const pageTitle = document.getElementById('current-page-title');

  let targetView = document.getElementById(`view-${viewName}`);
  if (!targetView) {
    viewName = 'dashboard';
    targetView = document.getElementById('view-dashboard');
  }

  // Update active view DOM
  views.forEach(v => v.classList.remove('active'));
  if (targetView) {
    targetView.classList.add('active');
  }

  // Update nav links
  navLinks.forEach(link => {
    if (link.dataset.view === viewName) {
      link.classList.add('active');
      link.setAttribute('aria-current', 'page');
    } else {
      link.classList.remove('active');
      link.removeAttribute('aria-current');
    }
  });

  // Update title
  if (pageTitle) {
    const titles = {
      dashboard: 'Dashboard Overview',
      expenses: 'Expenses & Income Management',
      assets: 'Assets & Personal Belongings',
      documents: 'Documents & Expiry Tracking',
      bills: 'Bills & Payment Tracking',
      reminders: 'Reminders & Tasks',
      maintenance: 'Maintenance Records',
      reports: 'Analytics & Visualization Reports',
      eda: 'EDA Lab & Exploratory Analytics',
      profile: 'User Profile & Settings',
      team: 'Team & Contributions'
    };
    setInteractiveHeadingText(pageTitle, titles[viewName] || 'LifeDesk');
  }

  // Automatically close mobile sidebar after selecting a navigation item
  closeMobileSidebar();

  // Scroll back to top smoothly on mobile view switches
  if (window.innerWidth <= 960) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  activeView = viewName;

  // Trigger view change listeners
  viewListeners.forEach(cb => {
    try {
      cb(viewName);
    } catch (err) {
      console.error('Error in view listener:', err);
    }
  });
}

export function getCurrentView() {
  return activeView;
}

export function setupRouter() {
  // Bind click on sidebar nav links (auto-closes sidebar via navigateTo)
  const navLinks = document.querySelectorAll('[data-view]');
  navLinks.forEach(link => {
    link.setAttribute('role', 'button');
    link.setAttribute('tabindex', '0');
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const view = link.dataset.view;
      if (view) {
        navigateTo(view);
      }
    });
    link.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const view = link.dataset.view;
        if (view) {
          navigateTo(view);
        }
      }
    });
  });

  // Mobile menu button toggle
  const mobileBtn = document.getElementById('mobile-menu-toggle');
  const mobileCloseBtn = document.getElementById('mobile-sidebar-close');
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');

  if (mobileBtn && sidebar) {
    mobileBtn.addEventListener('click', () => {
      const willOpen = !sidebar.classList.contains('open');
      setMobileSidebarState(willOpen);
    });
  }

  if (mobileCloseBtn) {
    mobileCloseBtn.addEventListener('click', closeMobileSidebar);
  }

  if (backdrop) {
    backdrop.addEventListener('click', closeMobileSidebar);
  }

  // Close drawer with Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebar?.classList.contains('open')) {
      closeMobileSidebar();
    }
  });

  // Reset mobile drawer state when resizing to desktop width
  window.addEventListener('resize', () => {
    if (window.innerWidth > 960 && sidebar?.classList.contains('open')) {
      closeMobileSidebar();
    }
  });
}
