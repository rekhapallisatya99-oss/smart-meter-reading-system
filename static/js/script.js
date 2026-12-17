/* ==========================================================================
   ElectroGrid - Smart Meter Reading System
   Frontend Application JavaScript Logic & REST API Integrations
   ========================================================================== */

// --- TOAST NOTIFICATIONS ---
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  
  let icon = 'fa-circle-info';
  if (type === 'success') icon = 'fa-circle-check';
  if (type === 'error') icon = 'fa-circle-xmark';
  if (type === 'warning') icon = 'fa-triangle-exclamation';

  toast.innerHTML = `
    <i class="fa-solid ${icon}"></i>
    <span>${message}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// --- UI HELPERS & NAVIGATION ---
function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  if (sidebar) sidebar.classList.toggle('mobile-open');
}

function updateClock() {
  const clockEl = document.getElementById('live-clock');
  if (clockEl) {
    const now = new Date();
    clockEl.textContent = now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ' ' + now.toLocaleTimeString();
  }
}
setInterval(updateClock, 1000);
updateClock();

// --- AUTHENTICATION ---
async function handleLogin(e) {
  e.preventDefault();
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value.trim();

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();

    if (data.success) {
      showToast('Login successful! Redirecting...', 'success');
      setTimeout(() => { window.location.href = '/dashboard'; }, 800);
    } else {
      showToast(data.message || 'Login failed', 'error');
    }
  } catch (err) {
    showToast('Network error while logging in.', 'error');
  }
}

async function logoutUser() {
  try {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  } catch (err) {
    window.location.href = '/login';
  }
}

// --- DASHBOARD DATA ---
let globalCustomers = [];
let globalReadings = [];
let globalBills = [];

async function loadDashboardData() {
  try {
    const res = await fetch('/api/dashboard/stats');
    const data = await res.json();

    if (data.success) {
      const stats = data.stats;
      
      document.getElementById('stat-total-customers').textContent = stats.total_customers.toLocaleString();
      document.getElementById('stat-total-meters').textContent = stats.total_meters.toLocaleString();
      document.getElementById('stat-total-consumption').childNodes[0].nodeValue = stats.total_consumption.toLocaleString() + ' ';
      document.getElementById('stat-month-revenue').textContent = '₹' + stats.current_month_revenue.toLocaleString('en-IN', { minimumFractionDigits: 2 });
      document.getElementById('stat-avg-consumption').childNodes[0].nodeValue = stats.avg_consumption.toLocaleString() + ' ';
      document.getElementById('stat-high-consumers').textContent = stats.high_consumers_count.toLocaleString();
      document.getElementById('stat-revenue-month').textContent = stats.current_month;

      // Render recent readings table
      const tbody = document.getElementById('recent-readings-tbody');
      if (tbody) {
        if (!stats.recent_readings || stats.recent_readings.length === 0) {
          tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color:var(--slate-400);">No meter readings found.</td></tr>`;
        } else {
          tbody.innerHTML = stats.recent_readings.map(r => `
            <tr>
              <td><strong style="color:var(--primary-600);">${r.reading_code}</strong></td>
              <td><strong>${r.customer_name}</strong></td>
              <td><code>${r.meter_number}</code></td>
              <td>${r.reading_date}</td>
              <td>${r.previous_reading.toLocaleString()}</td>
              <td>${r.current_reading.toLocaleString()}</td>
              <td><strong style="color:var(--slate-900);">${r.units_consumed.toLocaleString()}</strong></td>
              <td><span class="badge badge-${r.status === 'High Usage' ? 'danger' : (r.status === 'Estimated' ? 'warning' : 'success')}">${r.status}</span></td>
            </tr>
          `).join('');
        }
      }

      // Initialize Dashboard Charts
      if (window.renderDashboardCharts) {
        window.renderDashboardCharts(stats);
      }
    }
  } catch (err) {
    showToast('Failed to load dashboard statistics.', 'error');
  }
}

// --- CUSTOMERS MANAGEMENT ---
async function loadCustomers() {
  try {
    const search = document.getElementById('customer-search-input')?.value || '';
    const type = document.getElementById('customer-type-filter')?.value || '';
    
    const url = `/api/customers?search=${encodeURIComponent(search)}&type=${encodeURIComponent(type)}`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.success) {
      globalCustomers = data.data;
      const countTag = document.getElementById('customer-count-badge');
      if (countTag) countTag.textContent = `${data.count} Customers`;

      const tbody = document.getElementById('customers-table-body');
      if (!tbody) return;

      if (globalCustomers.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color:var(--slate-400); padding:2rem;">No customers match your search criteria.</td></tr>`;
        return;
      }

      tbody.innerHTML = globalCustomers.map(c => `
        <tr>
          <td><strong style="color:var(--primary-600);">${c.customer_code}</strong></td>
          <td><strong>${c.name}</strong></td>
          <td><code style="background:var(--slate-100); padding:0.15rem 0.4rem; border-radius:4px; font-weight:600;">${c.meter_number}</code></td>
          <td><span class="badge badge-${c.meter_type.includes('Commercial') ? 'info' : (c.meter_type.includes('Industrial') ? 'purple' : 'normal')}">${c.meter_type}</span></td>
          <td>${c.phone}</td>
          <td>${c.connection_date}</td>
          <td style="max-width:200px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${c.address}">${c.address}</td>
          <td style="text-align:right;">
            <div style="display:flex; gap:0.35rem; justify-content:flex-end;">
              <button class="btn btn-secondary btn-sm btn-icon" onclick="viewCustomer(${c.id})" title="View Details"><i class="fa-solid fa-eye"></i></button>
              <button class="btn btn-primary btn-sm btn-icon" onclick="editCustomer(${c.id})" title="Edit Profile"><i class="fa-solid fa-pen"></i></button>
              <button class="btn btn-danger btn-sm btn-icon" onclick="deleteCustomer(${c.id})" title="Delete"><i class="fa-solid fa-trash"></i></button>
            </div>
          </td>
        </tr>
      `).join('');
    }
  } catch (err) {
    showToast('Failed to fetch customers.', 'error');
  }
}

function filterCustomers() {
  loadCustomers();
}

function openAddCustomerModal() {
  document.getElementById('customerModalTitle').textContent = 'Register New Customer';
  document.getElementById('customerForm').reset();
  document.getElementById('customer_db_id').value = '';
  document.getElementById('cust_connection_date').value = new Date().toISOString().split('T')[0];
  document.getElementById('customerModal').classList.add('active');
}

function closeCustomerModal() {
  document.getElementById('customerModal').classList.remove('active');
}

function editCustomer(id) {
  const cust = globalCustomers.find(c => c.id === id);
  if (!cust) return;

  document.getElementById('customerModalTitle').textContent = 'Edit Customer Profile';
  document.getElementById('customer_db_id').value = cust.id;
  document.getElementById('cust_name').value = cust.name;
  document.getElementById('cust_meter_number').value = cust.meter_number;
  document.getElementById('cust_meter_type').value = cust.meter_type;
  document.getElementById('cust_phone').value = cust.phone;
  document.getElementById('cust_connection_date').value = cust.connection_date;
  document.getElementById('cust_address').value = cust.address;

  document.getElementById('customerModal').classList.add('active');
}

async function saveCustomer(e) {
  e.preventDefault();
  const id = document.getElementById('customer_db_id').value;
  
  const payload = {
    name: document.getElementById('cust_name').value.trim(),
    meter_number: document.getElementById('cust_meter_number').value.trim(),
    meter_type: document.getElementById('cust_meter_type').value,
    phone: document.getElementById('cust_phone').value.trim(),
    connection_date: document.getElementById('cust_connection_date').value,
    address: document.getElementById('cust_address').value.trim()
  };

  const url = id ? `/api/customers/${id}` : '/api/customers';
  const method = id ? 'PUT' : 'POST';

  try {
    const res = await fetch(url, {
      method: method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (data.success) {
      showToast(data.message, 'success');
      closeCustomerModal();
      loadCustomers();
    } else {
      showToast(data.message || 'Error saving customer', 'error');
    }
  } catch (err) {
    showToast('Failed to save customer.', 'error');
  }
}

async function deleteCustomer(id) {
  if (!confirm('Are you sure you want to delete this customer? This will also remove associated readings and bills.')) return;

  try {
    const res = await fetch(`/api/customers/${id}`, { method: 'DELETE' });
    const data = await res.json();

    if (data.success) {
      showToast('Customer deleted successfully.', 'success');
      loadCustomers();
    } else {
      showToast(data.message || 'Error deleting customer', 'error');
    }
  } catch (err) {
    showToast('Failed to delete customer.', 'error');
  }
}

async function viewCustomer(id) {
  try {
    const res = await fetch(`/api/customers/${id}`);
    const data = await res.json();

    if (data.success) {
      const cust = data.customer;
      const readings = data.readings;
      const bills = data.bills;

      const container = document.getElementById('viewCustomerContent');
      container.innerHTML = `
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:1rem; background-color:var(--slate-50); padding:1rem; border-radius:8px; margin-bottom:1.5rem; border:1px solid var(--slate-200);">
          <div>
            <strong style="font-size:1.1rem; color:var(--slate-900);">${cust.name}</strong> (${cust.customer_code})<br>
            <span style="font-size:0.85rem; color:var(--slate-600);"><i class="fa-solid fa-phone"></i> ${cust.phone}</span><br>
            <span style="font-size:0.85rem; color:var(--slate-600);"><i class="fa-solid fa-location-dot"></i> ${cust.address}</span>
          </div>
          <div>
            <span style="font-size:0.85rem; color:var(--slate-600);">Meter Number: <code>${cust.meter_number}</code></span><br>
            <span style="font-size:0.85rem; color:var(--slate-600);">Meter Type: <strong style="color:var(--primary-600);">${cust.meter_type}</strong></span><br>
            <span style="font-size:0.85rem; color:var(--slate-600);">Connection Date: ${cust.connection_date}</span>
          </div>
        </div>

        <h4 style="font-size:0.95rem; font-weight:700; margin-bottom:0.5rem; color:var(--slate-900);"><i class="fa-solid fa-gauge-high"></i> Reading History (${readings.length})</h4>
        <div class="table-responsive" style="max-height:180px; margin-bottom:1.5rem;">
          <table class="custom-table" style="font-size:0.8rem;">
            <thead>
              <tr><th>Reading Code</th><th>Date</th><th>Prev</th><th>Curr</th><th>Units</th><th>Status</th></tr>
            </thead>
            <tbody>
              ${readings.length === 0 ? '<tr><td colspan="6" style="text-align:center;">No readings recorded.</td></tr>' : readings.map(r => `
                <tr>
                  <td>${r.reading_code}</td>
                  <td>${r.reading_date}</td>
                  <td>${r.previous_reading}</td>
                  <td>${r.current_reading}</td>
                  <td><strong>${r.units_consumed} kWh</strong></td>
                  <td><span class="badge badge-${r.status==='High Usage'?'danger':'success'}">${r.status}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <h4 style="font-size:0.95rem; font-weight:700; margin-bottom:0.5rem; color:var(--slate-900);"><i class="fa-solid fa-file-invoice-dollar"></i> Billing History (${bills.length})</h4>
        <div class="table-responsive" style="max-height:180px;">
          <table class="custom-table" style="font-size:0.8rem;">
            <thead>
              <tr><th>Bill Code</th><th>Billing Date</th><th>Units</th><th>Total Amount</th><th>Status</th></tr>
            </thead>
            <tbody>
              ${bills.length === 0 ? '<tr><td colspan="5" style="text-align:center;">No bills recorded.</td></tr>' : bills.map(b => `
                <tr>
                  <td>${b.bill_code}</td>
                  <td>${b.billing_date}</td>
                  <td>${b.units_consumed} kWh</td>
                  <td><strong>₹${b.total_amount.toFixed(2)}</strong></td>
                  <td><span class="badge badge-${b.status==='Paid'?'success':'warning'}">${b.status}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;

      document.getElementById('viewCustomerModal').classList.add('active');
    }
  } catch (err) {
    showToast('Failed to load customer profile details.', 'error');
  }
}

function closeViewCustomerModal() {
  document.getElementById('viewCustomerModal').classList.remove('active');
}

// --- METER READINGS MANAGEMENT ---
async function loadCustomerDropdown() {
  try {
    const res = await fetch('/api/customers');
    const data = await res.json();
    if (data.success) {
      const select = document.getElementById('reading_customer_id');
      if (!select) return;

      select.innerHTML = '<option value="">-- Choose Customer --</option>' + data.data.map(c => `
        <option value="${c.id}" data-meter="${c.meter_number}">${c.name} (${c.customer_code} - ${c.meter_number})</option>
      `).join('');
    }
  } catch (err) {
    showToast('Failed to load customer dropdown list.', 'error');
  }
}

async function onCustomerSelectChange() {
  const select = document.getElementById('reading_customer_id');
  const custId = select.value;
  
  if (!custId) {
    document.getElementById('reading_meter_number').value = '';
    document.getElementById('reading_prev').value = '';
    calculateUnits();
    return;
  }

  const selectedOpt = select.options[select.selectedIndex];
  document.getElementById('reading_meter_number').value = selectedOpt.getAttribute('data-meter') || '';

  // Auto-fetch latest reading from API to pre-fill previous reading
  try {
    const res = await fetch(`/api/readings/latest/${custId}`);
    const data = await res.json();
    if (data.success) {
      document.getElementById('reading_prev').value = data.suggested_previous_reading;
      calculateUnits();
    }
  } catch (err) {
    console.error('Error pre-filling previous reading', err);
  }
}

function calculateUnits() {
  const prevVal = parseFloat(document.getElementById('reading_prev').value) || 0;
  const currVal = parseFloat(document.getElementById('reading_curr').value) || 0;

  const unitsInput = document.getElementById('reading_units');
  const alertBox = document.getElementById('reading-validation-alert');
  const estBanner = document.getElementById('tariff-est-banner');
  const estAmountEl = document.getElementById('tariff-est-amount');

  // PREVENT INVALID READINGS: Current < Previous
  if (currVal < prevVal && currVal > 0) {
    if (alertBox) alertBox.style.display = 'block';
    if (estBanner) estBanner.style.display = 'none';
    if (unitsInput) unitsInput.value = 'Invalid';
    return;
  }

  if (alertBox) alertBox.style.display = 'none';

  if (currVal >= prevVal) {
    const units = Math.round((currVal - prevVal) * 100) / 100;
    if (unitsInput) unitsInput.value = units;

    // Calculate live tariff estimation
    let total = 0;
    if (units > 0) {
      let u = units;
      if (u <= 100) total += u * 3;
      else if (u <= 200) total += (100 * 3) + ((u - 100) * 5);
      else if (u <= 500) total += (100 * 3) + (100 * 5) + ((u - 200) * 7);
      else total += (100 * 3) + (100 * 5) + (300 * 7) + ((u - 500) * 9);
      
      total = total * 1.05; // 5% tax
    }

    if (estBanner && estAmountEl && units > 0) {
      estAmountEl.textContent = '₹' + total.toFixed(2);
      estBanner.style.display = 'block';
    } else if (estBanner) {
      estBanner.style.display = 'none';
    }
  }
}

function resetReadingForm() {
  document.getElementById('reading-validation-alert').style.display = 'none';
  document.getElementById('tariff-est-banner').style.display = 'none';
}

async function submitReading(e) {
  e.preventDefault();
  const custId = document.getElementById('reading_customer_id').value;
  const readingDate = document.getElementById('reading_date').value;
  const prevReading = parseFloat(document.getElementById('reading_prev').value);
  const currReading = parseFloat(document.getElementById('reading_curr').value);
  const status = document.getElementById('reading_status').value;
  const notes = document.getElementById('reading_notes').value;

  if (currReading < prevReading) {
    showToast('Invalid reading: Current reading cannot be lower than Previous reading.', 'error');
    return;
  }

  try {
    const res = await fetch('/api/readings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_id: custId,
        reading_date: readingDate,
        previous_reading: prevReading,
        current_reading: currReading,
        status: status,
        notes: notes
      })
    });
    const data = await res.json();

    if (data.success) {
      showToast(data.message, 'success');
      document.getElementById('readingForm').reset();
      resetReadingForm();
      document.getElementById('reading_date').value = new Date().toISOString().split('T')[0];
      loadReadings();
    } else {
      showToast(data.message || 'Failed to submit reading.', 'error');
    }
  } catch (err) {
    showToast('Network error while saving reading.', 'error');
  }
}

async function loadReadings() {
  try {
    const search = document.getElementById('filter-search-reading')?.value || '';
    const month = document.getElementById('filter-month-reading')?.value || '';
    const status = document.getElementById('filter-status-reading')?.value || '';

    const url = `/api/readings?search=${encodeURIComponent(search)}&month=${encodeURIComponent(month)}&status=${encodeURIComponent(status)}`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.success) {
      globalReadings = data.data;
      const tbody = document.getElementById('readings-table-body');
      if (!tbody) return;

      if (globalReadings.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; color:var(--slate-400); padding:2rem;">No readings found matching filters.</td></tr>`;
        return;
      }

      tbody.innerHTML = globalReadings.map(r => `
        <tr>
          <td><strong style="color:var(--primary-600);">${r.reading_code}</strong></td>
          <td><strong>${r.customer_name}</strong></td>
          <td><code>${r.meter_number}</code></td>
          <td>${r.reading_date}</td>
          <td>${r.previous_reading.toLocaleString()}</td>
          <td>${r.current_reading.toLocaleString()}</td>
          <td><strong style="color:var(--slate-900);">${r.units_consumed.toLocaleString()} kWh</strong></td>
          <td><span class="badge badge-${r.status==='High Usage'?'danger':(r.status==='Estimated'?'warning':'success')}">${r.status}</span></td>
          <td>${r.total_amount ? `<span class="badge badge-${r.bill_status==='Paid'?'success':'pending'}">₹${r.total_amount.toFixed(2)} (${r.bill_status})</span>` : 'N/A'}</td>
          <td style="text-align:right;">
            <button class="btn btn-danger btn-sm btn-icon" onclick="deleteReading(${r.id})" title="Delete Reading"><i class="fa-solid fa-trash"></i></button>
          </td>
        </tr>
      `).join('');
    }
  } catch (err) {
    showToast('Failed to fetch meter readings log.', 'error');
  }
}

function filterReadings() {
  loadReadings();
}

function clearReadingFilters() {
  if (document.getElementById('filter-search-reading')) document.getElementById('filter-search-reading').value = '';
  if (document.getElementById('filter-month-reading')) document.getElementById('filter-month-reading').value = '';
  if (document.getElementById('filter-status-reading')) document.getElementById('filter-status-reading').value = '';
  loadReadings();
}

async function deleteReading(id) {
  if (!confirm('Delete this meter reading and associated bill?')) return;
  try {
    const res = await fetch(`/api/readings/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      showToast('Meter reading deleted.', 'success');
      loadReadings();
    }
  } catch (err) {
    showToast('Failed to delete reading.', 'error');
  }
}

// --- BILLING MANAGEMENT ---
async function loadBills() {
  try {
    const search = document.getElementById('bill-search-input')?.value || '';
    const status = document.getElementById('bill-status-filter')?.value || '';
    const month = document.getElementById('bill-month-filter')?.value || '';

    const url = `/api/bills?search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}&month=${encodeURIComponent(month)}`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.success) {
      globalBills = data.data;

      // Update Summary metrics
      let totalBilled = 0;
      let totalPaid = 0;
      let totalPending = 0;

      globalBills.forEach(b => {
        totalBilled += b.total_amount;
        if (b.status === 'Paid') totalPaid += b.total_amount;
        else totalPending += b.total_amount;
      });

      if (document.getElementById('billing-total-amount')) {
        document.getElementById('billing-total-amount').textContent = '₹' + totalBilled.toLocaleString('en-IN', { minimumFractionDigits: 2 });
        document.getElementById('billing-paid-amount').textContent = '₹' + totalPaid.toLocaleString('en-IN', { minimumFractionDigits: 2 });
        document.getElementById('billing-pending-amount').textContent = '₹' + totalPending.toLocaleString('en-IN', { minimumFractionDigits: 2 });
      }

      const tbody = document.getElementById('bills-table-body');
      if (!tbody) return;

      if (globalBills.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; color:var(--slate-400); padding:2rem;">No bills found matching criteria.</td></tr>`;
        return;
      }

      tbody.innerHTML = globalBills.map(b => `
        <tr>
          <td><strong style="color:var(--primary-600);">${b.bill_code}</strong></td>
          <td><strong>${b.customer_name}</strong></td>
          <td><code>${b.meter_number}</code></td>
          <td>${b.billing_date}</td>
          <td>${b.due_date}</td>
          <td>${b.units_consumed.toLocaleString()} kWh</td>
          <td><strong style="font-size:0.95rem; color:var(--slate-900);">₹${b.total_amount.toFixed(2)}</strong></td>
          <td><span class="badge badge-${b.status==='Paid'?'paid':'pending'}">${b.status}</span></td>
          <td>${b.payment_date || '-'}</td>
          <td style="text-align:right;">
            <div style="display:flex; gap:0.35rem; justify-content:flex-end;">
              <button class="btn btn-secondary btn-sm" onclick="viewInvoice(${b.id})" title="View Printable Invoice"><i class="fa-solid fa-file-invoice"></i> View</button>
              <button class="btn btn-${b.status==='Paid'?'warning':'success'} btn-sm" onclick="toggleBillStatus(${b.id}, '${b.status}')">
                ${b.status === 'Paid' ? '<i class="fa-solid fa-rotate-left"></i> Mark Pending' : '<i class="fa-solid fa-check"></i> Mark Paid'}
              </button>
            </div>
          </td>
        </tr>
      `).join('');
    }
  } catch (err) {
    showToast('Failed to load bills.', 'error');
  }
}

function filterBills() {
  loadBills();
}

function resetBillFilters() {
  if (document.getElementById('bill-search-input')) document.getElementById('bill-search-input').value = '';
  if (document.getElementById('bill-status-filter')) document.getElementById('bill-status-filter').value = '';
  if (document.getElementById('bill-month-filter')) document.getElementById('bill-month-filter').value = '';
  loadBills();
}

async function toggleBillStatus(id, currentStatus) {
  const newStatus = currentStatus === 'Paid' ? 'Pending' : 'Paid';
  try {
    const res = await fetch(`/api/bills/${id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus })
    });
    const data = await res.json();
    if (data.success) {
      showToast(`Bill status updated to ${newStatus}.`, 'success');
      loadBills();
    }
  } catch (err) {
    showToast('Failed to update status.', 'error');
  }
}

async function viewInvoice(id) {
  try {
    const res = await fetch(`/api/bills/${id}/invoice`);
    const data = await res.json();

    if (data.success) {
      const inv = data.invoice;
      const content = document.getElementById('invoiceModalContent');

      content.innerHTML = `
        <div class="invoice-box" id="printable-invoice">
          <div class="invoice-header-row">
            <div>
              <h2 style="font-size:1.4rem; font-weight:800; color:var(--primary-600);"><i class="fa-solid fa-bolt-lightning"></i> ElectroGrid Utility</h2>
              <p style="font-size:0.8rem; color:var(--slate-500);">Smart Metering & Power Distribution Services</p>
            </div>
            <div style="text-align:right;">
              <h3 style="font-size:1.1rem; font-weight:800; color:var(--slate-900);">${inv.bill_code}</h3>
              <span class="badge badge-${inv.status==='Paid'?'paid':'pending'}">${inv.status}</span>
            </div>
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:1rem; font-size:0.85rem; margin-bottom:1rem; background-color:var(--slate-50); padding:0.85rem; border-radius:6px;">
            <div>
              <strong>Customer Name:</strong> ${inv.customer_name}<br>
              <strong>Customer Code:</strong> ${inv.customer_code}<br>
              <strong>Address:</strong> ${inv.address}<br>
              <strong>Phone:</strong> ${inv.phone}
            </div>
            <div style="text-align:right;">
              <strong>Meter Number:</strong> <code>${inv.meter_number}</code><br>
              <strong>Meter Type:</strong> ${inv.meter_type}<br>
              <strong>Billing Date:</strong> ${inv.billing_date}<br>
              <strong>Due Date:</strong> ${inv.due_date}
            </div>
          </div>

          <table class="invoice-meta-table">
            <tr style="border-bottom:1px solid var(--slate-200);">
              <td class="label">Previous Reading</td>
              <td class="val">${inv.previous_reading.toLocaleString()} kWh</td>
            </tr>
            <tr style="border-bottom:1px solid var(--slate-200);">
              <td class="label">Current Reading</td>
              <td class="val">${inv.current_reading.toLocaleString()} kWh</td>
            </tr>
            <tr style="border-bottom:1px solid var(--slate-200); background-color:#f0f9ff;">
              <td class="label" style="font-weight:700; color:var(--primary-700);">Total Consumption</td>
              <td class="val" style="font-weight:800; color:var(--primary-700);">${inv.units_consumed.toLocaleString()} kWh</td>
            </tr>
          </table>

          <h4 style="font-size:0.88rem; font-weight:700; margin-top:1rem; margin-bottom:0.4rem; color:var(--slate-800);">Tariff Slab Calculation Breakdown:</h4>
          <table class="custom-table" style="font-size:0.8rem; margin-bottom:1rem;">
            <thead>
              <tr><th>Slab Tier</th><th>Rate</th><th>Units</th><th>Cost</th></tr>
            </thead>
            <tbody>
              ${inv.tariff_breakdown.map(t => `
                <tr>
                  <td>${t.tier}</td>
                  <td>₹${t.rate.toFixed(2)}</td>
                  <td>${t.units} kWh</td>
                  <td>₹${t.cost.toFixed(2)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <div style="border-top:2px solid var(--slate-200); padding-top:0.75rem; display:flex; flex-direction:column; gap:0.25rem; font-size:0.88rem;">
            <div style="display:flex; justify-content:space-between;">
              <span>Base Energy Charges:</span>
              <strong>₹${inv.base_amount.toFixed(2)}</strong>
            </div>
            <div style="display:flex; justify-content:space-between;">
              <span>Utility Surcharge / Tax (5%):</span>
              <strong>₹${inv.tax_amount.toFixed(2)}</strong>
            </div>
            <div style="display:flex; justify-content:space-between; font-size:1.15rem; color:var(--primary-700); border-top:1px solid var(--slate-200); padding-top:0.4rem; margin-top:0.4rem;">
              <strong>Total Invoice Amount:</strong>
              <strong>₹${inv.total_amount.toFixed(2)}</strong>
            </div>
          </div>
        </div>
      `;

      document.getElementById('invoiceModal').classList.add('active');
    }
  } catch (err) {
    showToast('Failed to load invoice.', 'error');
  }
}

function closeInvoiceModal() {
  document.getElementById('invoiceModal').classList.remove('active');
}

function printInvoice() {
  const content = document.getElementById('printable-invoice').innerHTML;
  const win = window.open('', '', 'height=700,width=800');
  win.document.write('<html><head><title>Print Invoice</title><link rel="stylesheet" href="/static/css/style.css"></head><body style="padding:2rem;">');
  win.document.write(content);
  win.document.write('</body></html>');
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); win.close(); }, 500);
}

// --- CONSUMPTION ANALYTICS PAGE ---
async function loadAnalyticsPage() {
  try {
    const res = await fetch('/api/analytics');
    const data = await res.json();
    if (data.success && window.renderAnalyticsCharts) {
      window.renderAnalyticsCharts(data);
    }
  } catch (err) {
    showToast('Failed to load analytics data.', 'error');
  }
}

// --- LOAD PLANNING PAGE ---
async function loadLoadPlanningPage() {
  try {
    const res = await fetch('/api/load-planning');
    const data = await res.json();

    if (data.success) {
      const m = data.metrics;
      document.getElementById('lp-total-load').childNodes[0].nodeValue = m.total_load.toLocaleString() + ' ';
      document.getElementById('lp-peak-load').childNodes[0].nodeValue = m.peak_load.toLocaleString() + ' ';
      document.getElementById('lp-avg-load').childNodes[0].nodeValue = m.avg_load.toLocaleString() + ' ';

      // Status Banner update
      const banner = document.getElementById('load-status-banner');
      const badge = document.getElementById('load-status-badge');
      const title = document.getElementById('load-status-title');
      const desc = document.getElementById('load-status-desc');

      banner.className = `load-status-box ${m.status_color}`;
      badge.className = `badge badge-${m.status_color}`;
      badge.textContent = m.status;
      title.textContent = `System Grid Status: ${m.status}`;
      desc.textContent = m.status_desc;

      // Render Area Load Distribution
      const areaList = document.getElementById('area-load-list');
      if (areaList) {
        areaList.innerHTML = data.area_distribution.map(a => `
          <div>
            <div style="display:flex; justify-content:space-between; font-size:0.85rem; font-weight:600; margin-bottom:0.25rem;">
              <span>${a.area}</span>
              <span>${a.percentage}% (${a.units.toLocaleString()} kWh)</span>
            </div>
            <div style="background:var(--slate-200); height:8px; border-radius:4px; overflow:hidden;">
              <div style="background:var(--primary-500); height:100%; width:${a.percentage}%;"></div>
            </div>
          </div>
        `).join('');
      }

      // Render Top Heavy Consumers Hotspots Table
      const tbody = document.getElementById('lp-heavy-consumers-tbody');
      if (tbody) {
        tbody.innerHTML = data.top_heavy_consumers.map(h => `
          <tr>
            <td><strong style="color:var(--primary-600);">${h.customer_code}</strong></td>
            <td><strong>${h.name}</strong></td>
            <td><code>${h.meter_number}</code></td>
            <td><span class="badge badge-${h.meter_type.includes('Industrial')?'purple':'info'}">${h.meter_type}</span></td>
            <td>${h.address}</td>
            <td><strong style="color:var(--slate-900);">${h.total_load.toLocaleString()} kWh</strong></td>
            <td><strong style="color:var(--electric-rose);">${h.peak_demand.toLocaleString()} kWh</strong></td>
          </tr>
        `).join('');
      }

      // Render Demand Trend Chart
      if (window.renderLoadDemandChart) {
        window.renderLoadDemandChart(data.demand_trend);
      }
    }
  } catch (err) {
    showToast('Failed to load load planning metrics.', 'error');
  }
}

// --- REPORTS & CSV EXPORT ---
let currentReportType = 'monthly_consumption';

async function selectReportTab(reportType) {
  currentReportType = reportType;
  
  // Highlight active button tab
  const tabContainer = document.getElementById('report-tab-buttons');
  if (tabContainer) {
    const btns = tabContainer.querySelectorAll('button');
    btns.forEach(b => {
      if (b.getAttribute('onclick').includes(reportType)) {
        b.className = 'btn btn-primary btn-sm';
      } else {
        b.className = 'btn btn-secondary btn-sm';
      }
    });
  }

  // Titles mapping
  const titles = {
    'monthly_consumption': 'Monthly Electricity Consumption Report',
    'customer_consumption': 'Customer-Wise Energy Usage Report',
    'revenue': 'Revenue & Payment Collection Report',
    'pending_bills': 'Outstanding Pending Bills Audit',
    'high_consumption': 'High Energy Consumers Report (>500 kWh)'
  };

  const titleHeading = document.getElementById('report-title-heading');
  if (titleHeading) titleHeading.querySelector('span').textContent = titles[reportType] || 'Report View';

  try {
    const res = await fetch(`/api/reports/${reportType}`);
    const data = await res.json();

    if (data.success) {
      const records = data.data;
      const countTag = document.getElementById('report-count-tag');
      if (countTag) countTag.textContent = `${records.length} Records`;

      const thead = document.getElementById('report-table-head');
      const tbody = document.getElementById('report-table-body');

      if (records.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--slate-400); padding:2rem;">No records found for this report.</td></tr>`;
        return;
      }

      // Build Headers & Rows dynamically based on report type
      if (reportType === 'monthly_consumption') {
        thead.innerHTML = `<tr><th>Month</th><th>Active Customers</th><th>Total Readings</th><th>Total Consumption (kWh)</th><th>Avg Consumption (kWh)</th></tr>`;
        tbody.innerHTML = records.map(r => `
          <tr>
            <td><strong>${r.month}</strong></td>
            <td>${r.active_customers}</td>
            <td>${r.total_readings}</td>
            <td><strong style="color:var(--primary-600);">${r.total_units.toLocaleString()} kWh</strong></td>
            <td>${r.avg_units.toFixed(1)} kWh</td>
          </tr>
        `).join('');
      } else if (reportType === 'customer_consumption') {
        thead.innerHTML = `<tr><th>Code</th><th>Name</th><th>Meter No</th><th>Meter Type</th><th>Readings Count</th><th>Total Units (kWh)</th><th>Avg Units</th></tr>`;
        tbody.innerHTML = records.map(r => `
          <tr>
            <td><strong>${r.customer_code}</strong></td>
            <td><strong>${r.name}</strong></td>
            <td><code>${r.meter_number}</code></td>
            <td><span class="badge badge-info">${r.meter_type}</span></td>
            <td>${r.readings_count}</td>
            <td><strong style="color:var(--primary-600);">${r.total_units.toLocaleString()} kWh</strong></td>
            <td>${r.avg_units.toFixed(1)} kWh</td>
          </tr>
        `).join('');
      } else if (reportType === 'revenue') {
        thead.innerHTML = `<tr><th>Month</th><th>Total Bills</th><th>Paid Bills</th><th>Pending Bills</th><th>Total Billed (₹)</th><th>Collected (₹)</th><th>Pending (₹)</th></tr>`;
        tbody.innerHTML = records.map(r => `
          <tr>
            <td><strong>${r.month}</strong></td>
            <td>${r.total_bills}</td>
            <td><span class="badge badge-success">${r.paid_bills} Paid</span></td>
            <td><span class="badge badge-warning">${r.pending_bills} Pending</span></td>
            <td>₹${r.total_revenue.toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
            <td><strong style="color:#059669;">₹${(r.collected_revenue || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</strong></td>
            <td><strong style="color:#d97706;">₹${(r.pending_revenue || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</strong></td>
          </tr>
        `).join('');
      } else if (reportType === 'pending_bills') {
        thead.innerHTML = `<tr><th>Bill Code</th><th>Customer Name</th><th>Meter No</th><th>Phone</th><th>Billing Date</th><th>Due Date</th><th>Units</th><th>Total Dues (₹)</th></tr>`;
        tbody.innerHTML = records.map(r => `
          <tr>
            <td><strong style="color:var(--primary-600);">${r.bill_code}</strong></td>
            <td><strong>${r.customer_name}</strong></td>
            <td><code>${r.meter_number}</code></td>
            <td>${r.phone}</td>
            <td>${r.billing_date}</td>
            <td><strong style="color:var(--electric-rose);">${r.due_date}</strong></td>
            <td>${r.units_consumed} kWh</td>
            <td><strong style="color:#d97706;">₹${r.total_amount.toFixed(2)}</strong></td>
          </tr>
        `).join('');
      } else if (reportType === 'high_consumption') {
        thead.innerHTML = `<tr><th>Reading Code</th><th>Customer Name</th><th>Meter No</th><th>Meter Type</th><th>Date</th><th>Units Consumed (kWh)</th><th>Status</th></tr>`;
        tbody.innerHTML = records.map(r => `
          <tr>
            <td><strong style="color:var(--primary-600);">${r.reading_code}</strong></td>
            <td><strong>${r.customer_name}</strong></td>
            <td><code>${r.meter_number}</code></td>
            <td><span class="badge badge-info">${r.meter_type}</span></td>
            <td>${r.reading_date}</td>
            <td><strong style="color:var(--electric-rose); font-size:1rem;">${r.units_consumed.toLocaleString()} kWh</strong></td>
            <td><span class="badge badge-danger">${r.status}</span></td>
          </tr>
        `).join('');
      }
    }
  } catch (err) {
    showToast('Failed to load report data.', 'error');
  }
}

function downloadCurrentReportCSV() {
  window.location.href = `/api/reports/export/${currentReportType}`;
  showToast(`Downloading ${currentReportType}_report.csv...`, 'success');
}

// --- DATABASE RESET ---
async function triggerResetSampleData() {
  if (!confirm('Re-seed database with default sample data? All newly added customers and readings will be replaced.')) return;

  try {
    const res = await fetch('/api/settings/reset-data', { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showToast('Sample data reset successfully.', 'success');
      setTimeout(() => window.location.reload(), 1000);
    } else {
      showToast(data.message || 'Reset failed.', 'error');
    }
  } catch (err) {
    showToast('Error resetting database sample data.', 'error');
  }
}
