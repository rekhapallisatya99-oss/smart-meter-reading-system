/* ==========================================================================
   ElectroGrid - Smart Meter Reading System
   Chart.js Initialization & Visualizations Engine
   ========================================================================== */

let dashConsumptionChartInstance = null;
let dashCategoryChartInstance = null;

let analyticsMonthlyChartInstance = null;
let analyticsDailyChartInstance = null;
let analyticsTopConsumersChartInstance = null;
let analyticsMeterTypeChartInstance = null;
let analyticsMonthlyRevenueChartInstance = null;
let analyticsBillStatusChartInstance = null;

let loadDemandChartInstance = null;

// --- DASHBOARD CHARTS ---
window.renderDashboardCharts = function(stats) {
  fetch('/api/analytics')
    .then(res => res.json())
    .then(data => {
      if (!data.success) return;

      // 1. Dashboard Monthly Consumption Chart
      const ctx1 = document.getElementById('dashboardConsumptionChart');
      if (ctx1) {
        if (dashConsumptionChartInstance) dashConsumptionChartInstance.destroy();

        dashConsumptionChartInstance = new Chart(ctx1, {
          type: 'line',
          data: {
            labels: data.monthly_consumption.labels,
            datasets: [{
              label: 'Monthly Consumption (kWh)',
              data: data.monthly_consumption.data,
              borderColor: '#0284c7',
              backgroundColor: 'rgba(2, 132, 199, 0.1)',
              borderWidth: 3,
              fill: true,
              tension: 0.35,
              pointBackgroundColor: '#0ea5e9',
              pointRadius: 5
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              y: { grid: { color: '#e2e8f0' }, ticks: { font: { family: 'Inter' } } },
              x: { grid: { display: false }, ticks: { font: { family: 'Inter' } } }
            }
          }
        });
      }

      // 2. Dashboard Category Chart
      const ctx2 = document.getElementById('dashboardCategoryChart');
      if (ctx2) {
        if (dashCategoryChartInstance) dashCategoryChartInstance.destroy();

        dashCategoryChartInstance = new Chart(ctx2, {
          type: 'doughnut',
          data: {
            labels: data.consumption_by_type.labels,
            datasets: [{
              data: data.consumption_by_type.data,
              backgroundColor: ['#0284c7', '#06b6d4', '#6366f1', '#f59e0b', '#10b981'],
              borderWidth: 2,
              borderColor: '#ffffff'
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { position: 'bottom', labels: { font: { family: 'Inter', size: 11 }, boxWidth: 12 } }
            },
            cutout: '70%'
          }
        });
      }
    });
};

// --- ANALYTICS PAGE CHARTS ---
window.renderAnalyticsCharts = function(data) {
  // 1. Monthly Consumption & Avg Trend
  const ctx1 = document.getElementById('chartMonthlyConsumption');
  if (ctx1) {
    if (analyticsMonthlyChartInstance) analyticsMonthlyChartInstance.destroy();
    analyticsMonthlyChartInstance = new Chart(ctx1, {
      type: 'line',
      data: {
        labels: data.monthly_consumption.labels,
        datasets: [
          {
            label: 'Total kWh',
            data: data.monthly_consumption.data,
            borderColor: '#0284c7',
            backgroundColor: 'rgba(2, 132, 199, 0.15)',
            borderWidth: 3,
            fill: true,
            tension: 0.3
          },
          {
            label: 'Avg kWh / Reading',
            data: data.monthly_consumption.avg_data,
            borderColor: '#f59e0b',
            borderWidth: 2,
            borderDash: [5, 5],
            fill: false,
            tension: 0.3
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { grid: { color: '#e2e8f0' } }, x: { grid: { display: false } } }
      }
    });
  }

  // 2. Daily Consumption Spikes
  const ctx2 = document.getElementById('chartDailyConsumption');
  if (ctx2) {
    if (analyticsDailyChartInstance) analyticsDailyChartInstance.destroy();
    analyticsDailyChartInstance = new Chart(ctx2, {
      type: 'bar',
      data: {
        labels: data.daily_consumption.labels,
        datasets: [{
          label: 'Daily Units (kWh)',
          data: data.daily_consumption.data,
          backgroundColor: '#0ea5e9',
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { grid: { color: '#e2e8f0' } }, x: { grid: { display: false } } }
      }
    });
  }

  // 3. Top Consumers Horizontal Bar Chart
  const ctx3 = document.getElementById('chartTopConsumers');
  if (ctx3) {
    if (analyticsTopConsumersChartInstance) analyticsTopConsumersChartInstance.destroy();
    analyticsTopConsumersChartInstance = new Chart(ctx3, {
      type: 'bar',
      data: {
        labels: data.highest_consumers.labels,
        datasets: [{
          label: 'Cumulative Units (kWh)',
          data: data.highest_consumers.data,
          backgroundColor: ['#6366f1', '#0284c7', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'],
          borderRadius: 6
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } }
      }
    });
  }

  // 4. Meter Type Share Doughnut
  const ctx4 = document.getElementById('chartMeterTypeShare');
  if (ctx4) {
    if (analyticsMeterTypeChartInstance) analyticsMeterTypeChartInstance.destroy();
    analyticsMeterTypeChartInstance = new Chart(ctx4, {
      type: 'doughnut',
      data: {
        labels: data.consumption_by_type.labels,
        datasets: [{
          data: data.consumption_by_type.data,
          backgroundColor: ['#0284c7', '#06b6d4', '#6366f1', '#f59e0b']
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' } },
        cutout: '65%'
      }
    });
  }

  // 5. Monthly Revenue Bar Chart
  const ctx5 = document.getElementById('chartMonthlyRevenue');
  if (ctx5) {
    if (analyticsMonthlyRevenueChartInstance) analyticsMonthlyRevenueChartInstance.destroy();
    analyticsMonthlyRevenueChartInstance = new Chart(ctx5, {
      type: 'bar',
      data: {
        labels: data.monthly_revenue.labels,
        datasets: [{
          label: 'Monthly Revenue (₹)',
          data: data.monthly_revenue.data,
          backgroundColor: '#10b981',
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: {
            grid: { color: '#e2e8f0' },
            ticks: { callback: value => '₹' + value.toLocaleString() }
          }
        }
      }
    });
  }

  // 6. Paid vs Pending Revenue Pie Chart
  const ctx6 = document.getElementById('chartBillStatusRevenue');
  if (ctx6) {
    if (analyticsBillStatusChartInstance) analyticsBillStatusChartInstance.destroy();
    analyticsBillStatusChartInstance = new Chart(ctx6, {
      type: 'pie',
      data: {
        labels: data.bill_status.labels.map((l, i) => `${l} (₹${data.bill_status.revenues[i].toLocaleString()})`),
        datasets: [{
          data: data.bill_status.revenues,
          backgroundColor: ['#10b981', '#f59e0b']
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' } }
      }
    });
  }
};

// --- LOAD PLANNING DEMAND TREND CHART ---
window.renderLoadDemandChart = function(trend) {
  const ctx = document.getElementById('chartLoadDemandTrend');
  if (!ctx) return;

  if (loadDemandChartInstance) loadDemandChartInstance.destroy();

  loadDemandChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: trend.labels,
      datasets: [
        {
          label: 'Total Load Demand (kWh)',
          data: trend.load,
          borderColor: '#0284c7',
          backgroundColor: 'rgba(2, 132, 199, 0.1)',
          borderWidth: 3,
          fill: true,
          tension: 0.3
        },
        {
          label: 'Peak Load Spike (kWh)',
          data: trend.peak,
          borderColor: '#f43f5e',
          borderWidth: 2,
          borderDash: [4, 4],
          fill: false,
          tension: 0.3
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { grid: { color: '#e2e8f0' } },
        x: { grid: { display: false } }
      }
    }
  });
};
