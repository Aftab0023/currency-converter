/**
 * CurrencyPro - Rates JavaScript
 * Exchange rates management page functionality
 */

document.addEventListener('DOMContentLoaded', function() {
    // ========================================
    // DOM ELEMENTS
    // ========================================
    const searchInput = document.getElementById('search-rates');
    const resetBtn = document.getElementById('reset-rates-btn');
    const ratesGrid = document.getElementById('rates-grid');

    // Store original rates for reset functionality
    let originalRates = {};

    // ========================================
    // INITIALIZE
    // ========================================
    function initialize() {
        storeOriginalRates();
        setupEventListeners();
        setupRateInputs();
    }

    // ========================================
    // STORE ORIGINAL RATES
    // ========================================
    function storeOriginalRates() {
        document.querySelectorAll('.rate-input').forEach(input => {
            const code = input.dataset.code;
            originalRates[code] = input.value;
        });
    }

    // ========================================
    // EVENT LISTENERS
    // ========================================
    function setupEventListeners() {
        // Search functionality
        searchInput?.addEventListener('input', debounce(handleSearch, 300));

        // Reset button
        resetBtn?.addEventListener('click', handleReset);
    }

    // ========================================
    // SETUP RATE INPUTS
    // ========================================
    function setupRateInputs() {
        document.querySelectorAll('.rate-input').forEach(input => {
            const code = input.dataset.code;
            const editBtn = input.parentElement.querySelector('.edit-btn');

            // Edit button click
            editBtn?.addEventListener('click', () => {
                input.focus();
                input.select();
            });

            // Input change
            input.addEventListener('change', () => handleRateChange(input, code));
            input.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    input.blur();
                    handleRateChange(input, code);
                }
            });

            // Update example on input
            input.addEventListener('input', () => {
                updateExample(input, code);
            });
        });
    }

    // ========================================
    // HANDLE RATE CHANGE
    // ========================================
    function handleRateChange(input, code) {
        const newRate = parseFloat(input.value);
        
        if (isNaN(newRate) || newRate <= 0) {
            showToast('Please enter a valid rate', 'error');
            input.value = originalRates[code];
            return;
        }

        // In a real application, you would save this to the server
        // For now, we'll just show a toast and update local storage
        
        // Save to local storage as "custom rates"
        let customRates = JSON.parse(localStorage.getItem('customRates') || '{}');
        customRates[code] = newRate;
        localStorage.setItem('customRates', JSON.stringify(customRates));

        // Update original rates
        originalRates[code] = newRate;

        // Update example
        updateExample(input, code);

        showToast(`${code} rate updated to ${newRate}`, 'success');

        // Visual feedback
        input.style.borderColor = 'var(--success-color, #10b981)';
        setTimeout(() => {
            input.style.borderColor = '';
        }, 1000);
    }

    // ========================================
    // UPDATE EXAMPLE
    // ========================================
    function updateExample(input, code) {
        const rate = parseFloat(input.value);
        const exampleEl = input.closest('.rate-item').querySelector('.rate-example span');
        
        if (!isNaN(rate) && rate > 0) {
            exampleEl.textContent = `1 USD = ${rate.toFixed(2)} ${code}`;
        }
    }

    // ========================================
    // HANDLE SEARCH
    // ========================================
    function handleSearch(e) {
        const query = e.target.value.toLowerCase();
        const items = document.querySelectorAll('.rate-item');

        items.forEach(item => {
            const code = item.dataset.code.toLowerCase();
            const name = item.dataset.name;
            
            const matches = code.includes(query) || name.includes(query);
            item.style.display = matches ? '' : 'none';
        });
    }

    // ========================================
    // HANDLE RESET
    // ========================================
    function handleReset() {
        confirmDialog(
            'Are you sure you want to reset all rates to default? This will clear your custom rates.',
            () => {
                // Clear custom rates from local storage
                localStorage.removeItem('customRates');

                // Reload page to get default rates from server
                showToast('Resetting rates...', 'info');
                setTimeout(() => {
                    window.location.reload();
                }, 500);
            }
        );
    }

    // ========================================
    // LOAD CUSTOM RATES
    // ========================================
    function loadCustomRates() {
        const customRates = JSON.parse(localStorage.getItem('customRates') || '{}');
        
        Object.entries(customRates).forEach(([code, rate]) => {
            const input = document.querySelector(`.rate-input[data-code="${code}"]`);
            if (input) {
                input.value = rate;
                updateExample(input, code);
            }
        });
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
            if (confirm(message)) {
                onConfirm();
            } else if (onCancel) {
                onCancel();
            }
        }
    }

    // ========================================
    // EXPORT/IMPORT FUNCTIONALITY (BONUS)
    // ========================================
    function exportRates() {
        const rates = {};
        document.querySelectorAll('.rate-input').forEach(input => {
            rates[input.dataset.code] = parseFloat(input.value);
        });

        const dataStr = JSON.stringify(rates, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        
        const link = document.createElement('a');
        link.href = URL.createObjectURL(dataBlob);
        link.download = 'exchange-rates.json';
        link.click();

        showToast('Rates exported successfully!', 'success');
    }

    function importRates(file) {
        const reader = new FileReader();
        
        reader.onload = (e) => {
            try {
                const rates = JSON.parse(e.target.result);
                
                Object.entries(rates).forEach(([code, rate]) => {
                    const input = document.querySelector(`.rate-input[data-code="${code}"]`);
                    if (input) {
                        input.value = rate;
                        handleRateChange(input, code);
                    }
                });

                showToast('Rates imported successfully!', 'success');
            } catch (error) {
                showToast('Invalid file format', 'error');
            }
        };

        reader.readAsText(file);
    }

    // Make export/import available globally
    window.exportRates = exportRates;
    window.importRates = importRates;

    // Load custom rates on startup
    loadCustomRates();

    // Start
    initialize();
});
