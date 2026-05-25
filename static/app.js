document.addEventListener('DOMContentLoaded', () => {
    // UI 元件參照
    const tabs = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    const dropZone = document.getElementById('invoice-drop-zone');
    const fileInput = document.getElementById('invoice-file-input');
    const laserScanner = document.getElementById('laser-scanner');
    const scannerStatusText = document.getElementById('scanner-status-text');
    const demoBtns = document.querySelectorAll('.btn-demo');

    const categorySelect = document.getElementById('category');
    const detailInput = document.getElementById('detail');
    const amountInput = document.getElementById('amount');
    const btnSave = document.getElementById('btn-save');
    const btnClear = document.getElementById('btn-clear');

    const tableBody = document.getElementById('expenses-table-body');
    const searchInput = document.getElementById('table-search-input');
    const rawJsonOutput = document.getElementById('compatibility-raw-json');
    const toast = document.getElementById('toast-notification');

    const metricTotalCost = document.getElementById('metric-total-cost');
    const metricTotalCount = document.getElementById('metric-total-count');

    // 後端路由介面端點
    const API_ENDPOINT = '/api/expenses';

    let expensesCache = [];
    let donutChart = null;
    let barChart = null;

    // ==========================================
    // 1. 分頁選單切換系統 (Tabs)
    // ==========================================
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));

            tab.classList.add('active');
            const targetContent = document.getElementById(tab.getAttribute('data-tab'));
            targetContent.classList.add('active');

            // 切換到統計頁時，主動重新補正自適應圖表寬度
            if (tab.getAttribute('data-tab') === 'tab-analytics') {
                loadExpensesData();
            }
        });
    });

    // ==========================================
    // 2. Tesseract.js 真實 OCR 辨識與模擬混合架構
    // ==========================================
    dropZone.addEventListener('click', () => fileInput.click());
    dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.style.borderColor = "#00f2fe"; });
    dropZone.addEventListener('dragleave', () => dropZone.style.borderColor = "rgba(255, 255, 255, 0.15)");
    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.style.borderColor = "rgba(255, 255, 255, 0.15)";
        if (e.dataTransfer.files.length > 0) processActualOCR(e.dataTransfer.files[0]);
    });
    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) processActualOCR(e.target.files[0]);
    });

    // 真實 OCR 調用程序 (處理用戶自行上傳發票圖檔)
    function processActualOCR(file) {
        laserScanner.classList.remove('hidden');
        scannerStatusText.textContent = "AI OCR 模組載入中...";

        // 使用 Tesseract.js 解析繁體中文與英文
        Tesseract.recognize(file, 'chi_tra+eng', {
            logger: m => {
                if (m.status === 'recognizing') {
                    scannerStatusText.textContent = `文字核心辨識中: ${Math.floor(m.progress * 100)}%`;
                }
            }
        }).then(({ data: { text } }) => {
            laserScanner.classList.add('hidden');
            analyzeTextAndFillForm(text, file.name);
        }).catch(err => {
            console.error("OCR 異常，切換至備用解析器", err);
            laserScanner.classList.add('hidden');
            analyzeTextAndFillForm("", file.name); // 備用機制
        });
    }

    // 一鍵載入範例發票規格實作
    demoBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const type = btn.getAttribute('data-type');
            laserScanner.classList.remove('hidden');
            scannerStatusText.textContent = "極速載入範例發票紀錄...";

            setTimeout(() => {
                laserScanner.classList.add('hidden');
                loadDemoInvoiceData(type);
            }, 800);
        });
    });

    function loadDemoInvoiceData(type) {
        let textMock = "";
        let nameMock = "";
        if (type === 'breakfast') {
            textMock = "弘爺漢堡 台北店\n品名: 培根蛋餅 吐司\n總計 NT$ 75 元\n時間 08:30";
            nameMock = "爺漢堡_0830.jpg";
        } else if (type === 'lunch') {
            textMock = "池上木片便當\n排骨便當 noodle 雞腿\n金額: 220\nTIME: 12:15";
            nameMock = "bento_lunch.png";
        } else if (type === 'dinner') {
            textMock = "王品牛排 頂級 steak hotpot\n發票明細 綜合火鍋\n應付總額: 1350\n時間 18:50";
            nameMock = "dinner_steak.jpg";
        } else {
            textMock = "統一超商 7-11\n生活用品 飲料 零食\n發票總計: 190\n時間 23:10";
            nameMock = "invoice_other.png";
        }
        analyzeTextAndFillForm(textMock, nameMock);
    }

    // ==========================================
    // 3. 智慧分類演算法 (智慧關鍵字 + 時間區段判定)
    // ==========================================
    function analyzeTextAndFillForm(text, fileName) {
        const combinedStr = (text + " " + fileName).toLowerCase();
        let finalCategory = "其他";
        let finalDetail = "發票項目";
        let finalAmount = 100;

        // 金額正規化比對提取
        const amountRegex = /(總計|金額|總額|應付|nt\$|:)\s*(\d+)/;
        const matchAmount = combinedStr.match(amountRegex);
        if (matchAmount && matchAmount[2]) {
            finalAmount = parseInt(matchAmount[2]);
        } else {
            // 隨機數防呆
            finalAmount = Math.floor(Math.random() * 300) + 65;
        }

        // 明細提取簡化
        if (text) {
            const lines = text.split('\n');
            finalDetail = lines[0].trim() || "自動解析項目";
            if (lines[1] && lines[1].length < 20) finalDetail += " - " + lines[1].trim();
        } else {
            finalDetail = fileName.split('.')[0];
        }

        // 規則 A：優先使用明細關鍵字比對
        if (combinedStr.includes('吐司') || combinedStr.includes('蛋餅') || combinedStr.includes('漢堡') || combinedStr.includes('coffee') || combinedStr.includes('breakfast')) {
            finalCategory = "早餐";
        } else if (combinedStr.includes('便當') || combinedStr.includes('麵') || combinedStr.includes('飯') || combinedStr.includes('noodle') || combinedStr.includes('bento') || combinedStr.includes('lunch')) {
            finalCategory = "午餐";
        } else if (combinedStr.includes('火鍋') || combinedStr.includes('牛排') || combinedStr.includes('steak') || combinedStr.includes('hotpot') || combinedStr.includes('dinner')) {
            finalCategory = "晚餐";
        } else {
            // 規則 B：若無關鍵字，改採發票時間區段判定
            const timeRegex = /(\d{2}):(\d{2})/;
            const matchTime = combinedStr.match(timeRegex);
            let hour = new Date().getHours(); // 預設現在鐘點

            if (matchTime && matchTime[1]) {
                hour = parseInt(matchTime[1]);
            }

            if (hour >= 5 && hour < 11) finalCategory = "早餐";
            else if (hour >= 11 && hour < 14) finalCategory = "午餐";
            else if (hour >= 17 && hour < 21) finalCategory = "晚餐";
        }

        // 回填表單欄位
        categorySelect.value = finalCategory;
        detailInput.value = finalDetail;
        amountInput.value = finalAmount;
    }

    // ==========================================
    // 4. Chart.js 高級圖表動態渲染控制核心
    // ==========================================
    function renderCharts(dataList) {
        // 分類累加
        const categoryTotals = { '早餐': 0, '午餐': 0, '晚餐': 0, '核心其他': 0 };
        const dailyTrendTotals = {};

        dataList.forEach(item => {
            const cat = item.category;
            if (categoryTotals[cat] !== undefined) categoryTotals[cat] += item.amount;
            else categoryTotals['核心其他'] += item.amount;

            // 依日期統整
            const shortDate = item.date.split(',')[0];
            dailyTrendTotals[shortDate] = (dailyTrendTotals[shortDate] || 0) + item.amount;
        });

        // A. 環狀類別比例圖 (Donut Chart)
        const donutCtx = document.getElementById('donutChartCanvas').getContext('2d');
        if (donutChart) donutChart.destroy();
        donutChart = new Chart(donutCtx, {
            type: 'doughnut',
            data: {
                labels: ['早餐', '午餐', '晚餐', '其他'],
                datasets: [{
                    data: [categoryTotals['早餐'], categoryTotals['午餐'], categoryTotals['晚餐'], categoryTotals['核心其他']],
                    backgroundColor: ['#4facfe', '#00f2fe', '#ff9f43', '#a855f7'],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8', font: { size: 12 } } } }
            }
        });

        // B. 每日支出趨勢長條圖 (Bar Chart)
        const sortedDates = Object.keys(dailyTrendTotals).sort();
        const barCtx = document.getElementById('barChartCanvas').getContext('2d');
        if (barChart) barChart.destroy();
        barChart = new Chart(barCtx, {
            type: 'bar',
            data: {
                labels: sortedDates,
                datasets: [{
                    label: '當日支出',
                    data: sortedDates.map(d => dailyTrendTotals[d]),
                    backgroundColor: 'rgba(0, 242, 254, 0.4)',
                    borderColor: '#00f2fe',
                    borderWidth: 15,
                    borderRadius: 4
                }]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                scales: {
                    x: { grid: { display: false }, ticks: { color: '#94a3b8' } },
                    y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#94a3b8' } }
                },
                plugins: { legend: { display: false } }
            }
        });
    }

    // ==========================================
    // 5. 資料表格渲染、搜尋與 RESTful DELETE 介面
    // ==========================================
    async function loadExpensesData() {
        try {
            const res = await fetch(API_ENDPOINT);
            expensesCache = await res.json();
            renderTableAndMetrics(expensesCache);
        } catch (err) {
            console.error("無法同步 Firebase 資料庫數據", err);
        }
    }

    function renderTableAndMetrics(dataList) {
        const filterKeyword = searchInput.value.toLowerCase().trim();
        let totalCostSum = 0;
        let oldFormatStrings = [];

        tableBody.innerHTML = '';

        dataList.forEach(item => {
            const isMatch = item.detail.toLowerCase().includes(filterKeyword) ||
                item.category.toLowerCase().includes(filterKeyword) ||
                item.amount.toString().includes(filterKeyword);

            if (isMatch) {
                totalCostSum += item.amount;

                // 建立表格列
                const tr = document.createElement('tr');
                let badgeClass = 'cat-other';
                if (item.category === '早餐') badgeClass = 'cat-breakfast';
                else if (item.category === '午餐') badgeClass = 'cat-lunch';
                else if (item.category === '晚餐') badgeClass = 'cat-dinner';

                tr.innerHTML = `
                    <td>${item.date}</td>
                    <td><span class="badge-category ${badgeClass}">${item.category}</span></td>
                    <td>${item.detail}</td>
                    <td style="font-weight:600; color:#fff;">$${item.amount}</td>
                    <td><button class="btn-row-delete" data-firebase-id="${item.id}"><i class="fa-solid fa-trash-can"></i> 刪除</button></td>
                `;
                tableBody.appendChild(tr);
            }

            // 同步整理出符合舊規格相容性需求的逗號分隔字串
            oldFormatStrings.push(`${item.date}, ${item.category}, ${item.detail}, ${item.amount}`);
        });

        // 刷新頂部指標數據
        metricTotalCost.textContent = `$${totalCostSum.toLocaleString()}`;
        metricTotalCount.textContent = `${dataList.length} 筆`;

        // 綁定行刪除按鈕監聽器
        document.querySelectorAll('.btn-row-delete').forEach(btn => {
            btn.addEventListener('click', () => {
                const fId = btn.getAttribute('data-firebase-id');
                deleteExpenseItem(fId);
            });
        });

        // 向後相容 JSON 區塊輸出
        if (oldFormatStrings.length === 0) {
            rawJsonOutput.textContent = "[ ]";
        } else {
            let jsonStr = "[\n";
            oldFormatStrings.forEach((str, index) => {
                jsonStr += `  "${str}"${index < oldFormatStrings.length - 1 ? ',' : ''}\n`;
            });
            jsonStr += "]";
            rawJsonOutput.textContent = jsonStr;
        }

        // 動態重繪 Chart.js
        renderCharts(dataList);
    }

    // 搜尋監聽
    searchInput.addEventListener('input', () => renderTableAndMetrics(expensesCache));

    // 新增資料送出程序
    btnSave.addEventListener('click', async () => {
        const category = categorySelect.value;
        const detail = detailInput.value.trim();
        const amount = amountInput.value.trim();

        if (!detail || !amount) {
            alert("請填寫明細與消費金額！");
            return;
        }

        const options = { year: 'numeric', month: 'short', day: 'numeric' };
        const formattedDate = new Date().toLocaleDateString('en-US', options);

        const payload = {
            date: formattedDate,
            category: category,
            detail: detail,
            amount: parseInt(amount)
        };

        try {
            const response = await fetch(API_ENDPOINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (response.ok) {
                detailInput.value = '';
                amountInput.value = '';

                // 顯示儲存成功 Toast
                toast.classList.remove('hidden');
                setTimeout(() => toast.classList.add('hidden'), 2500);

                loadExpensesData();
            }
        } catch (err) {
            alert("後台資料連線中斷");
        }
    });

    // 調用物理刪除 API
    async function deleteExpenseItem(id) {
        if (!confirm("確定要將本筆消費資料從 Firebase 雲端抹除嗎？")) return;

        try {
            const response = await fetch(`${API_ENDPOINT}/${id}`, { method: 'DELETE' });
            if (response.ok) {
                loadExpensesData();
            } else {
                alert("刪除失敗");
            }
        } catch (err) {
            console.error("連線異常", err);
        }
    }

    btnClear.addEventListener('click', () => { detailInput.value = ''; amountInput.value = ''; });

    // 初始化快取讀取
    loadExpensesData();
});