/* ============================================================
   SHADOW MONARCH — Shared JS Utilities
   ============================================================ */

// Animate stat bars on load
function animateStatBars() {
  document.querySelectorAll('.stat-bar-fill[data-width]').forEach((bar, i) => {
    bar.style.width = '0%';
    setTimeout(() => {
      bar.style.transition = `width 1.2s cubic-bezier(0.4,0,0.2,1) ${i * 100}ms`;
      bar.style.width = bar.dataset.width;
    }, 200);
  });
}

// Animate progress bars (EXP, etc.)
function animateProgressBars() {
  document.querySelectorAll('.exp-bar-fill[data-width]').forEach(bar => {
    bar.style.width = '0%';
    setTimeout(() => {
      bar.style.transition = 'width 2s cubic-bezier(0.4,0,0.2,1)';
      bar.style.width = bar.dataset.width;
    }, 300);
  });
}

// Stagger-fade cards
function animateCards() {
  document.querySelectorAll('.anim-card').forEach((card, i) => {
    card.style.opacity = '0';
    card.style.transform = 'translateY(16px)';
    setTimeout(() => {
      card.style.transition = `opacity 0.5s ease ${i * 80}ms, transform 0.5s ease ${i * 80}ms`;
      card.style.opacity = '1';
      card.style.transform = 'translateY(0)';
    }, 200 + i * 80);
  });
}

// Counter animation
function animateCounter(el, target, duration = 1500) {
  let start = 0;
  const step = Math.ceil(target / (duration / 16));
  const timer = setInterval(() => {
    start += step;
    if (start >= target) { start = target; clearInterval(timer); }
    el.textContent = start.toLocaleString();
  }, 16);
}

// Active nav highlight
function setActiveNav(page) {
  document.querySelectorAll('.sidebar-link').forEach(link => {
    link.classList.remove('active');
    if (link.dataset.page === page) link.classList.add('active');
  });
}

// Run on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  animateStatBars();
  animateProgressBars();
  animateCards();

  // Counter els
  document.querySelectorAll('[data-counter]').forEach(el => {
    const val = parseInt(el.dataset.counter, 10);
    animateCounter(el, val);
  });

  // Sidebar toggle for mobile
  const toggleBtn = document.getElementById('sidebar-toggle');
  const sidebar = document.getElementById('sidebar');
  if (toggleBtn && sidebar) {
    toggleBtn.addEventListener('click', () => {
      sidebar.classList.toggle('sidebar-open');
    });
  }
});
