# Smart Meter Reading System (ElectroGrid SMRS)

A full-stack, responsive web application designed for utility companies to store, manage, analyze, and bill electricity meter readings in a structured database system.

---

## 📌 Problem Statement & Objective
Utility companies often struggle with unstructured, manual, or fragmented electricity meter data. This application provides a centralized, modern digital solution to manage customer accounts, record smart meter readings with strict validation, calculate tiered tariffs automatically, track billing and payments, analyze consumption patterns with interactive charts, and conduct electrical load planning.

---

## ⚡ Core Features

1. **Operational Dashboard**
   - Live KPI cards: Total Customers, Total Smart Meters, Total Electricity Consumption (kWh), Current Month's Estimated Revenue (₹), Average Consumption per Reading, and High-Consumption Customers Count (>500 kWh).
   - Real-time recent meter readings table and quick visual summary charts.

2. **Customer Management**
   - Full CRUD operations: Add new customers, Edit profiles, Delete customers, View complete customer history.
   - Search by name, customer code, phone, address or meter number.
   - Categorize by meter type (*Single Phase Domestic*, *Three Phase Commercial*, *Solar Dual-Way*, *Industrial High Load*).

3. **Smart Meter Reading Management**
   - Meter Reading Entry Form with automatic meter number autofill & latest reading pre-fill.
   - **Automatic Consumption Calculation**: $\text{Units Consumed} = \text{Current Reading} - \text{Previous Reading}$.
   - **Validation Protection**: Prevents invalid readings (i.e. Current Reading < Previous Reading).
   - Real-time estimated bill calculation preview.

4. **Automated Billing System**
   - Configurable 4-Tier Tariff Structure:
     - **0 – 100 units**: ₹3.00 / unit
     - **101 – 200 units**: ₹5.00 / unit
     - **201 – 500 units**: ₹7.00 / unit
     - **Above 500 units**: ₹9.00 / unit
     - *Standard utility surcharge of 5% tax applied automatically.*
   - Toggle payment status (**Paid** / **Pending**).
   - Interactive, printable invoice modal with full tariff slab breakdown.

5. **Consumption Analytics**
   - Interactive Chart.js charts:
     - Monthly Electricity Consumption Trend (Line Chart)
     - Daily / Recent Consumption Spikes (Bar Chart)
     - Top Highest Consuming Customers (Horizontal Bar Chart)
     - Consumption Share by Meter Category (Doughnut Chart)
     - Monthly Revenue Trend (Bar Chart)
     - Paid vs Pending Revenue Distribution (Pie Chart)

6. **Grid Load Planning & Monitoring**
   - Real-time System Load Status Indicator (**Normal Load**, **High Load**, **Critical Load**).
   - Metrics for Total Current Active Load, Peak Demand Spikes, and Average Load.
   - Regional Area Load Distribution (%) and heavy load customer hotspot table.

7. **Reports & CSV Export**
   - View and export 5 audit-ready report categories:
     - *Monthly Consumption Report*
     - *Customer-Wise Consumption Report*
     - *Revenue Report*
     - *Pending Bills Dues Audit*
     - *High Consumption Report (>500 kWh)*
   - One-click **Export as CSV** for any report.

8. **Database & Validation**
   - SQLite structured database (`database.db`) with foreign key constraints.
   - Automatic realistic sample data seed (15 customers, 15 meters, 5 months of readings, and bills).

---

## 🛠️ Technology Stack
- **Frontend**: HTML5, CSS3 (Vanilla CSS Custom Design System), JavaScript (ES6+)
- **Backend**: Python 3 (Flask REST API & Jinja2 Templates)
- **Database**: SQLite 3
- **Charts**: Chart.js (CDN)
- **Icons & Fonts**: FontAwesome 6, Inter Google Font

---

## 📂 Project Structure

```
SMART METER READING SYSTEM/
│
├── app.py                   # Main Flask REST API & Web Routes Application
├── database.py              # SQLite Schema Init, Sample Data Seeding & Tariff Logic
├── database.db              # SQLite Database File (auto-created on startup)
├── requirements.txt         # Python Dependencies (Flask, Werkzeug)
├── README.md                # Project Documentation
│
├── templates/
│   ├── base.html            # Master Layout (Sidebar, Top Header, Toast System)
│   ├── login.html           # Authentication Login Page
│   ├── dashboard.html       # Main Operations Dashboard
│   ├── customers.html       # Customer Directory & CRUD Modals
│   ├── readings.html        # Meter Reading Form & History Logs
│   ├── billing.html         # Invoices & Payment Status Toggle
│   ├── analytics.html       # Chart.js Consumption & Revenue Graphs
│   ├── load_planning.html   # Grid Load Capacity & Status Monitor
│   ├── reports.html         # Report Tables & CSV Exporter
│   └── settings.html        # Tariff Reference & System Reset Tool
│
└── static/
    ├── css/
    │   └── style.css        # Responsive Corporate Design System & Utility CSS
    └── js/
        ├── script.js        # Core Application Logic, REST Fetchers & Handlers
        └── charts.js        # Chart.js Visualizations Controller
```

---

## 🚀 Installation & Local Execution Guide

### Prerequisites
- Python 3.8 or higher installed on your system.

### Steps to Run

1. **Open your Terminal / Command Prompt** and navigate to the project directory:
   ```bash
   cd "SMART METER READING SYSTEM"
   ```

2. **Install Dependencies**:
   ```bash
   pip install -r requirements.txt
   ```

3. **Launch the Flask Application**:
   ```bash
   python app.py
   ```

4. **Access in Web Browser**:
   Open your browser and navigate to:
   [http://127.0.0.1:5000](http://127.0.0.1:5000)

5. **Login Credentials**:
   - **Username**: `admin`
   - **Password**: `admin123`

---

## 🌐 Key REST API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Authenticate user session |
| `GET` | `/api/customers` | Fetch list of customers (with optional search/filter) |
| `POST` | `/api/customers` | Register a new customer |
| `PUT` | `/api/customers/<id>` | Update customer profile |
| `DELETE` | `/api/customers/<id>` | Delete customer account |
| `GET` | `/api/readings` | Fetch meter readings log |
| `POST` | `/api/readings` | Record new reading & auto-generate bill |
| `GET` | `/api/readings/latest/<customer_id>` | Fetch latest reading for auto pre-fill |
| `GET` | `/api/bills` | Fetch billing invoices |
| `PUT` | `/api/bills/<id>/status` | Toggle Paid / Pending status |
| `GET` | `/api/bills/<id>/invoice` | Fetch itemized invoice breakdown |
| `GET` | `/api/dashboard/stats` | Fetch dashboard KPI metrics |
| `GET` | `/api/analytics` | Fetch datasets for Chart.js |
| `GET` | `/api/load-planning` | Fetch grid load metrics & status |
| `GET` | `/api/reports/<report_type>` | Fetch report table dataset |
| `GET` | `/api/reports/export/<report_type>` | Download CSV report file |
| `POST` | `/api/settings/reset-data` | Re-seed sample data |
