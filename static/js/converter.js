/**
 * CurrencyPro - Converter JavaScript
 * Custom flag dropdown + conversion logic.
 */

document.addEventListener('DOMContentLoaded', function () {

    const amountInput    = document.getElementById('amount');
    const amountSymbol   = document.getElementById('amount-symbol');
    const fromHidden     = document.getElementById('from-currency');
    const toHidden       = document.getElementById('to-currency');
    const swapBtn        = document.getElementById('swap-btn');
    const converterForm  = document.getElementById('converter-form');
    const resultSection  = document.getElementById('result-section');
    const resultFlag     = document.getElementById('result-flag');
    const resultSymbol   = document.getElementById('result-symbol');
    const resultValue    = document.getElementById('result-value');
    const resultCurrency = document.getElementById('result-currency');
    const exchangeRate   = document.getElementById('exchange-rate');
    const originalAmount = document.getElementById('original-amount');
    const saveBtn        = document.getElementById('save-btn');
    const shareBtn       = document.getElementById('share-btn');
    const quickGrid      = document.getElementById('quick-grid');

    let lastResult = null;

    // =============================================
    // CUSTOM SELECT LOGIC
    // =============================================
    function initCustomSelect(wrapperId, hiddenId, defaultCode) {
        const wrapper  = document.getElementById(wrapperId);
        const trigger  = wrapper.querySelector('.custom-select-trigger');
        const dropdown = wrapper.querySelector('.custom-select-dropdown');
        const search   = wrapper.querySelector('.select-search');
        const options  = wrapper.querySelectorAll('.select-option');
        const hidden   = document.getElementById(hiddenId);
        const flagImg  = trigger.querySelector('.select-flag');
        const codeEl   = trigger.querySelector('.select-code');
        const nameEl   = trigger.querySelector('.select-name');

        function selectOption(opt) {
            options.forEach(o => o.classList.remove('selected'));
            opt.classList.add('selected');
            hidden.value   = opt.dataset.value;
            flagImg.src    = opt.querySelector('.option-flag').src;
            codeEl.textContent = opt.dataset.value;
            nameEl.textContent = opt.dataset.name;
            wrapper.classList.remove('open');
            search.value = '';
            options.forEach(o => o.style.display = '');
            // update amount symbol if this is the "from" select
            if (hiddenId === 'from-currency') {
                amountSymbol.textContent = opt.dataset.symbol;
            }
            wrapper.dispatchEvent(new Event('change'));
        }

        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            // close all other dropdowns
            document.querySelectorAll('.custom-select-wrapper.open').forEach(w => {
                if (w !== wrapper) w.classList.remove('open');
            });
            wrapper.classList.toggle('open');
            if (wrapper.classList.contains('open')) search.focus();
        });

        search.addEventListener('input', () => {
            const q = search.value.toLowerCase();
            options.forEach(opt => {
                const match = opt.dataset.value.toLowerCase().includes(q) ||
                              opt.dataset.name.toLowerCase().includes(q);
                opt.style.display = match ? '' : 'none';
            });
        });

        options.forEach(opt => {
            opt.addEventListener('click', () => selectOption(opt));
        });

        // set initial selection
        const initial = wrapper.querySelector(`.select-option[data-value="${defaultCode}"]`);
        if (initial) selectOption(initial);

        return {
            getValue: () => hidden.value,
            setValue: (code) => {
                const opt = wrapper.querySelector(`.select-option[data-value="${code}"]`);
                if (opt) selectOption(opt);
            },
            getSymbol: () => {
                const opt = wrapper.querySelector(`.select-option[data-value="${hidden.value}"]`);
                return opt ? opt.dataset.symbol : '';
            },
            getCc: () => {
                const opt = wrapper.querySelector(`.select-option[data-value="${hidden.value}"]`);
                return opt ? opt.dataset.cc : '';
            }
        };
    }

    const fromSelect = initCustomSelect('from-wrapper', 'from-currency', 'USD');
    const toSelect   = initCustomSelect('to-wrapper',   'to-currency',   'EUR');

    // close dropdowns on outside click
    document.addEventListener('click', () => {
        document.querySelectorAll('.custom-select-wrapper.open')
            .forEach(w => w.classList.remove('open'));
    });

    // =============================================
    // EVENT LISTENERS
    // =============================================
    swapBtn.addEventListener('click', swapCurrencies);
    converterForm.addEventListener('submit', handleConvert);
    saveBtn?.addEventListener('click', saveConversion);
    shareBtn?.addEventListener('click', shareConversion);

    const debouncedConvert = window.CurrencyPro.debounce(() => {
        if (parseFloat(amountInput.value) > 0) handleConvert(new Event('submit'));
    }, 600);
    amountInput.addEventListener('input', debouncedConvert);

    document.getElementById('from-wrapper').addEventListener('change', () => {
        if (parseFloat(amountInput.value) > 0) handleConvert(new Event('submit'));
    });
    document.getElementById('to-wrapper').addEventListener('change', () => {
        if (parseFloat(amountInput.value) > 0) handleConvert(new Event('submit'));
    });

    // =============================================
    // SWAP
    // =============================================
    function swapCurrencies() {
        const tmp = fromSelect.getValue();
        fromSelect.setValue(toSelect.getValue());
        toSelect.setValue(tmp);

        swapBtn.style.transform = 'rotate(180deg) scale(1.1)';
        setTimeout(() => { swapBtn.style.transform = ''; }, 300);

        if (parseFloat(amountInput.value) > 0) handleConvert(new Event('submit'));
        window.CurrencyPro.showToast('Currencies swapped!', 'info', 1500);
    }

    // =============================================
    // CONVERT
    // =============================================
    async function handleConvert(e) {
        e.preventDefault();

        const amount = parseFloat(amountInput.value);
        const from   = fromSelect.getValue();
        const to     = toSelect.getValue();

        if (!amount || amount <= 0) {
            window.CurrencyPro.showToast('Please enter a valid amount', 'warning');
            return;
        }

        const convertBtn = converterForm.querySelector('.convert-btn');
        const origHTML   = convertBtn.innerHTML;
        convertBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Converting…';
        convertBtn.disabled  = true;

        try {
            const res  = await fetch('/api/convert', {
                method:  'POST',
                headers: { 'Content-Type': 'application/json' },
                body:    JSON.stringify({ from_currency: from, to_currency: to, amount })
            });
            const data = await res.json();

            if (data.success) {
                lastResult = data;
                displayResult(data);
                updateAlerts(from, to);
                updateChart(from, to);
                window.CurrencyPro.showToast('Conversion successful!', 'success');
            } else {
                window.CurrencyPro.showToast(data.error || 'Conversion failed', 'error');
            }
        } catch {
            window.CurrencyPro.showToast('Network error. Is the Flask server running?', 'error');
        } finally {
            convertBtn.innerHTML = origHTML;
            convertBtn.disabled  = false;
        }
    }

    // =============================================
    // DISPLAY RESULT
    // =============================================
    function displayResult(data) {
        // Show flag image in result
        if (resultFlag) {
            const cc = toSelect.getCc();
            resultFlag.innerHTML = `<img src="https://flagcdn.com/32x24/${cc}.png" alt="${data.to_currency}" style="border-radius:3px;vertical-align:middle">`;
        }
        resultSymbol.textContent   = data.to_symbol;
        resultValue.textContent    = window.CurrencyPro.formatNumber(data.converted_amount, 2);
        resultCurrency.textContent = data.to_currency;
        exchangeRate.textContent   = `1 ${data.from_currency} = ${window.CurrencyPro.formatNumber(data.exchange_rate, 2)} ${data.to_currency}`;
        originalAmount.textContent = `${data.from_symbol}${window.CurrencyPro.formatNumber(data.amount, 2)} ${data.from_currency}`;

        resultSection.classList.remove('hidden');
        if (window.innerWidth < 768) {
            resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }

    // =============================================
    // SAVE / SHARE
    // =============================================
    function saveConversion() {
        if (!lastResult) return;
        let saved = JSON.parse(localStorage.getItem('savedConversions') || '[]');
        saved.unshift({ ...lastResult, savedAt: new Date().toISOString() });
        if (saved.length > 20) saved = saved.slice(0, 20);
        localStorage.setItem('savedConversions', JSON.stringify(saved));
        window.CurrencyPro.showToast('Conversion saved!', 'success');
    }

    async function shareConversion() {
        if (!lastResult) return;
        const text = `${lastResult.from_symbol}${window.CurrencyPro.formatNumber(lastResult.amount)} ${lastResult.from_currency}` +
            ` = ${lastResult.to_symbol}${window.CurrencyPro.formatNumber(lastResult.converted_amount)} ${lastResult.to_currency}`;
        if (navigator.share) {
            try { await navigator.share({ title: 'Currency Conversion', text }); }
            catch { window.CurrencyPro.copyToClipboard(text); }
        } else {
            window.CurrencyPro.copyToClipboard(text);
        }
    }

    // =============================================
    // QUICK CONVERSIONS
    // =============================================
    const pairs = [
        ['USD','EUR'],['USD','GBP'],['USD','JPY'],['USD','INR'],
        ['EUR','GBP'],['EUR','USD'],['GBP','USD'],['USD','CNY']
    ];

    const ccMap = {};
    document.querySelectorAll('#from-options .select-option').forEach(opt => {
        ccMap[opt.dataset.value] = opt.dataset.cc;
    });

    quickGrid.innerHTML = pairs.map(([from, to]) => `
        <div class="quick-item" data-from="${from}" data-to="${to}">
            <div class="quick-flags">
                <img src="https://flagcdn.com/24x18/${ccMap[from]||'un'}.png" style="border-radius:2px" alt="${from}">
                <i class="fas fa-arrow-right" style="font-size:.6rem;color:var(--text-muted)"></i>
                <img src="https://flagcdn.com/24x18/${ccMap[to]||'un'}.png" style="border-radius:2px" alt="${to}">
            </div>
            <div class="quick-pair">${from} → ${to}</div>
            <div class="quick-rate">Click to convert</div>
        </div>`).join('');

    quickGrid.querySelectorAll('.quick-item').forEach(item => {
        item.addEventListener('click', () => {
            fromSelect.setValue(item.dataset.from);
            toSelect.setValue(item.dataset.to);
            converterForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
            if (amountInput.value) handleConvert(new Event('submit'));
        });
    });

    // =============================================
    // POPULAR CURRENCY CARDS
    // =============================================
    document.querySelectorAll('.currency-card').forEach(card => {
        card.addEventListener('click', () => {
            toSelect.setValue(card.dataset.code);
            converterForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
            window.CurrencyPro.showToast(`${card.dataset.code} selected as target`, 'info', 1500);
        });
    });

    // =============================================
    // SMART ALERTS
    // =============================================
    async function updateAlerts(from, to) {
        const container = document.getElementById('alerts-container');
        container.innerHTML = '';
        try {
            const res  = await fetch(`/api/alerts/${from}/${to}`);
            const data = await res.json();
            if (!data.success || !data.alerts.length) return;

            data.alerts.forEach(alert => {
                const el = document.createElement('div');
                el.className = `alert-banner ${alert.level}`;
                el.innerHTML = `
                    <span class="alert-icon">${alert.icon}</span>
                    <div class="alert-body">
                        <div class="alert-title">${alert.title}</div>
                        <div class="alert-message">${alert.message}</div>
                    </div>
                    <button class="alert-dismiss" title="Dismiss"><i class="fas fa-times"></i></button>`;
                el.querySelector('.alert-dismiss').addEventListener('click', () => {
                    el.style.transition = 'opacity 0.3s, transform 0.3s';
                    el.style.opacity = '0';
                    el.style.transform = 'translateX(20px)';
                    setTimeout(() => el.remove(), 300);
                });
                container.appendChild(el);
            });
        } catch { /* silent fail */ }
    }

    // =============================================
    // CHART
    // =============================================
    let chartInstance = null;

    async function updateChart(from, to) {
        const card = document.getElementById('chart-card');
        try {
            const res  = await fetch(`/api/chart/${from}/${to}`);
            const data = await res.json();
            if (!data.success || data.points.length < 1) { card.style.display = 'none'; return; }

            card.style.display = 'block';
            document.getElementById('chart-title').textContent    = `${from} → ${to} Rate Trend`;
            document.getElementById('chart-subtitle').textContent = `Last ${data.points.length} data point${data.points.length > 1 ? 's' : ''}`;
            document.getElementById('chart-current-rate').textContent =
                `1 ${from} = ${window.CurrencyPro.formatNumber(data.current_rate, 2)} ${to}`;

            const labels = data.points.map(p => p.t);
            const values = data.points.map(p => p.rate);

            const isDark  = document.documentElement.getAttribute('data-theme') === 'dark';
            const gridCol = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)';
            const textCol = isDark ? '#99f6e4' : '#1f5e58';

            if (chartInstance) chartInstance.destroy();

            chartInstance = new Chart(document.getElementById('rateChart'), {
                type: 'line',
                data: {
                    labels,
                    datasets: [{
                        label: `1 ${from} in ${to}`,
                        data: values,
                        borderColor: '#0d9488',
                        backgroundColor: 'rgba(13,148,136,0.10)',
                        borderWidth: 2.5,
                        pointRadius: data.points.length > 20 ? 0 : 4,
                        pointHoverRadius: 6,
                        pointBackgroundColor: '#0d9488',
                        fill: true,
                        tension: 0.35,
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    interaction: { mode: 'index', intersect: false },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            callbacks: {
                                label: ctx => ` 1 ${from} = ${window.CurrencyPro.formatNumber(ctx.parsed.y, 2)} ${to}`
                            }
                        }
                    },
                    scales: {
                        x: {
                            ticks: { color: textCol, maxTicksLimit: 6, maxRotation: 0, font: { size: 11 } },
                            grid:  { color: gridCol }
                        },
                        y: {
                            ticks: { color: textCol, font: { size: 11 } },
                            grid:  { color: gridCol }
                        }
                    }
                }
            });
        } catch { card.style.display = 'none'; }
    }

    // re-render chart on theme toggle
    document.getElementById('theme-toggle')?.addEventListener('click', () => {
        setTimeout(() => {
            const from = fromSelect.getValue();
            const to   = toSelect.getValue();
            if (from && to) updateChart(from, to);
        }, 50);
    });


    const reuseData = sessionStorage.getItem('reuseConversion');
    if (reuseData) {
        const { from, to, amount } = JSON.parse(reuseData);
        sessionStorage.removeItem('reuseConversion');
        fromSelect.setValue(from);
        toSelect.setValue(to);
        amountInput.value = amount;
        handleConvert(new Event('submit'));
    }
});
