/**
 * CurrencyPro - History JavaScript
 * Conversion history page functionality
 */

document.addEventListener('DOMContentLoaded', function() {
    // ========================================
    // DOM ELEMENTS
    // ========================================
    const searchInput = document.getElementById('search-input');
    const clearAllBtn = document.getElementById('clear-all-btn');
    const totalConversionsEl = document.getElementById('total-conversions');
    const todayConversionsEl = document.getElementById('today-conversions');
    const uniqueCurrenciesEl = document.getElementById('unique-currencies');

    // ========================================
    // INITIALIZE
    // ========================================
    function initialize() {
        setupEventListeners();
        updateStats();
        setupTableActions();
    }

    // ========================================
    // EVENT LISTENERS
    // ========================================
    function setupEventListeners() {
        // Search functionality
        searchInput?.addEventListener('input', debounce(handleSearch, 300));

        // Clear all button
        clearAllBtn?.addEventListener('click', handleClearAll);
    }

    // ========================================
    // SETUP TABLE ACTIONS
    // ========================================
    function setupTableActions() {
        // Reuse buttons
        document.querySelectorAll('.reuse-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const from = btn.dataset.from;
                const to = btn.dataset.to;
                const amount = btn.dataset.amount;

                // Store in session storage for converter page
                sessionStorage.setItem('reuseConversion', JSON.stringify({
                    from, to, amount
                }));

                // Navigate to converter
                window.location.href = '/';
            });
        });

        // Delete buttons
        document.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.id;
                const row = btn.closest('tr');

                confirmDialog(
                    'Are you sure you want to delete this conversion?',
                    () => deleteConversion(id, row),
                    () => {} // Cancel callback
                );
            });
        });
    }

    // ========================================
    // HANDLE SEARCH
    // ========================================
    function handleSearch(e) {
        const query = e.target.value.toLowerCase();
        const rows = document.querySelectorAll('.history-table tbody tr');

        rows.forEach(row => {
            const text = row.textContent.toLowerCase();
            row.style.display = text.includes(query) ? '' : 'none';
        });
    }

    // ========================================
    // HANDLE CLEAR ALL
    // ========================================
    function handleClearAll() {
        const rows = document.querySelectorAll('.history-table tbody tr');
        
        if (rows.length === 0) {
            showToast('No conversions to clear', 'warning');
            return;
        }

        confirmDialog(
            `Are you sure you want to delete all ${rows.length} conversions?`,
            async () => {
                try {
                    // Delete all conversions
                    const deletePromises = Array.from(rows).map(row => {
                        const id = row.dataset.id;
                        return fetch(`/api/history/${id}`, { method: 'DELETE' });
                    });

                    await Promise.all(deletePromises);

                    // Remove rows from table
                    rows.forEach(row => row.remove());

                    // Show empty state
                    showEmptyState();
                    updateStats();

                    showToast('All conversions cleared!', 'success');
                } catch (error) {
                    console.error('Error clearing history:', error);
                    showToast('Failed to clear history', 'error');
                }
            }
        );
    }

    // ========================================
    // DELETE SINGLE CONVERSION
    // ========================================
    async function deleteConversion(id, row) {
        try {
            const response = await fetch(`/api/history/${id}`, {
                method: 'DELETE'
            });

            const data = await response.json();

            if (data.success) {
                // Animate row removal
                row.style.transition = 'all 0.3s ease';
                row.style.opacity = '0';
                row.style.transform = 'translateX(-20px)';

                setTimeout(() => {
                    row.remove();
                    updateStats();

                    // Check if table is empty
                    const remainingRows = document.querySelectorAll('.history-table tbody tr');
                    if (remainingRows.length === 0) {
                        showEmptyState();
                    }
                }, 300);

                showToast('Conversion deleted!', 'success');
            } else {
                showToast(data.error || 'Failed to delete', 'error');
            }
        } catch (error) {
            console.error('Error deleting conversion:', error);
            showToast('Network error. Please try again.', 'error');
        }
    }

    // ========================================
    // SHOW EMPTY STATE
    // ========================================
    function showEmptyState() {
        const tableResponsive = document.querySelector('.table-responsive');
        if (tableResponsive) {
            tableResponsive.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">
                        <i class="fas fa-inbox"></i>
                    </div>
                    <h3>No conversions yet</h3>
                    <p>Start converting currencies to see your history here.</p>
                    <a href="/" class="btn-primary">
                        <i class="fas fa-calculator"></i> Start Converting
                    </a>
                </div>
            `;
        }
    }

    // ========================================
    // UPDATE STATS
    // ========================================
    function updateStats() {
        const rows = document.querySelectorAll('.history-table tbody tr');
        
        // Total conversions
        if (totalConversionsEl) {
            animateNumber(totalConversionsEl, rows.length);
        }

        // Today's conversions
        if (todayConversionsEl) {
            const today = new Date().toDateString();
            let todayCount = 0;
            
            rows.forEach(row => {
                const dateCell = row.querySelector('.date');
                if (dateCell) {
                    const rowDate = new Date(dateCell.textContent).toDateString();
                    if (rowDate === today) {
                        todayCount++;
                    }
                }
            });
            
            animateNumber(todayConversionsEl, todayCount);
        }

        // Unique currencies
        if (uniqueCurrenciesEl) {
            const currencies = new Set();
            
            rows.forEach(row => {
                const fromCode = row.querySelector('td:nth-child(2) .code')?.textContent;
                const toCode = row.querySelector('td:nth-child(3) .code')?.textContent;
                
                if (fromCode) currencies.add(fromCode);
                if (toCode) currencies.add(toCode);
            });
            
            animateNumber(uniqueCurrenciesEl, currencies.size);
        }
    }

    // ========================================
    // ANIMATE NUMBER
    // ========================================
    function animateNumber(element, target) {
        const start = parseInt(element.textContent) || 0;
        const duration = 500;
        const startTime = performance.now();

        function update(currentTime) {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            
            // Easing function
            const easeOutQuart = 1 - Math.pow(1 - progress, 4);
            const current = Math.round(start + (target - start) * easeOutQuart);
            
            element.textContent = current;
            
            if (progress < 1) {
                requestAnimationFrame(update);
            }
        }

        requestAnimationFrame(update);
    }

    // ========================================
    // UTILITY FUNCTIONS
    // ========================================
    function debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    }

    function showToast(message, type = 'info', duration = 3000) {
        if (window.CurrencyPro && window.CurrencyPro.showToast) {
            window.CurrencyPro.showToast(message, type, duration);
        }
    }

    function confirmDialog(message, onConfirm, onCancel) {
        if (window.CurrencyPro && window.CurrencyPro.confirmDialog) {
            window.CurrencyPro.confirmDialog(message, onConfirm, onCancel);
        } else {
            // Fallback to native confirm
            if (confirm(message)) {
                onConfirm();
            } else if (onCancel) {
                onCancel();
            }
        }
    }

    // ========================================
    // CHECK FOR REUSE CONVERSION
    // ========================================
    const reuseData = sessionStorage.getItem('reuseConversion');
    if (reuseData) {
        const { from, to, amount } = JSON.parse(reuseData);
        // The converter page will handle this
        sessionStorage.removeItem('reuseConversion');
    }

    // Start
    initialize();
});
