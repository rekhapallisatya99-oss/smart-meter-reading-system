from flask import Flask, render_template, request, jsonify, redirect, url_for, session, make_response
import sqlite3
import csv
import io
from datetime import datetime
from database import get_db_connection, init_db, seed_sample_data, calculate_tariff

app = Flask(__name__)
app.secret_key = 'smart_meter_secret_key_electrogrid_2026'

# Ensure database is initialized before serving requests
init_db()

# --- HELPER FUNCTIONS ---
def is_logged_in():
    return 'user_id' in session

def generate_code(prefix, count):
    return f"{prefix}-{1000 + count + 1}"

# --- AUTH API ROUTES ---
@app.route('/api/auth/login', methods=['POST'])
def api_login():
    data = request.get_json() or {}
    username = data.get('username', '').strip()
    password = data.get('password', '').strip()

    if not username or not password:
        return jsonify({'success': False, 'message': 'Username and password are required.'}), 400

    conn = get_db_connection()
    user = conn.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    conn.close()

    if user and user['password'] == password:
        session['user_id'] = user['id']
        session['username'] = user['username']
        session['name'] = user['name']
        session['role'] = user['role']
        return jsonify({
            'success': True,
            'message': 'Login successful',
            'user': {'username': user['username'], 'name': user['name'], 'role': user['role']}
        })
    else:
        return jsonify({'success': False, 'message': 'Invalid username or password.'}), 401

@app.route('/api/auth/logout', methods=['POST', 'GET'])
def api_logout():
    session.clear()
    if request.method == 'GET':
        return redirect(url_for('login_page'))
    return jsonify({'success': True, 'message': 'Logged out successfully'})

@app.route('/api/auth/me', methods=['GET'])
def api_me():
    if not is_logged_in():
        return jsonify({'authenticated': False}), 401
    return jsonify({
        'authenticated': True,
        'user': {
            'username': session.get('username'),
            'name': session.get('name'),
            'role': session.get('role')
        }
    })

# --- PAGE ROUTES ---
@app.route('/login')
def login_page():
    if is_logged_in():
        return redirect(url_for('dashboard_page'))
    return render_template('login.html')

@app.route('/')
@app.route('/dashboard')
def dashboard_page():
    if not is_logged_in():
        return redirect(url_for('login_page'))
    return render_template('dashboard.html', active_page='dashboard')

@app.route('/customers')
def customers_page():
    if not is_logged_in():
        return redirect(url_for('login_page'))
    return render_template('customers.html', active_page='customers')

@app.route('/readings')
def readings_page():
    if not is_logged_in():
        return redirect(url_for('login_page'))
    return render_template('readings.html', active_page='readings')

@app.route('/billing')
def billing_page():
    if not is_logged_in():
        return redirect(url_for('login_page'))
    return render_template('billing.html', active_page='billing')

@app.route('/analytics')
def analytics_page():
    if not is_logged_in():
        return redirect(url_for('login_page'))
    return render_template('analytics.html', active_page='analytics')

@app.route('/load-planning')
def load_planning_page():
    if not is_logged_in():
        return redirect(url_for('login_page'))
    return render_template('load_planning.html', active_page='load_planning')

@app.route('/reports')
def reports_page():
    if not is_logged_in():
        return redirect(url_for('login_page'))
    return render_template('reports.html', active_page='reports')

@app.route('/settings')
def settings_page():
    if not is_logged_in():
        return redirect(url_for('login_page'))
    return render_template('settings.html', active_page='settings')


# --- REST API ENDPOINTS ---

# 1. CUSTOMERS API
@app.route('/api/customers', methods=['GET'])
def get_customers():
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    search = request.args.get('search', '').strip()
    meter_type = request.args.get('type', '').strip()

    conn = get_db_connection()
    query = "SELECT * FROM customers WHERE 1=1"
    params = []

    if search:
        query += " AND (name LIKE ? OR customer_code LIKE ? OR meter_number LIKE ? OR phone LIKE ? OR address LIKE ?)"
        term = f"%{search}%"
        params.extend([term, term, term, term, term])

    if meter_type:
        query += " AND meter_type = ?"
        params.append(meter_type)

    query += " ORDER BY id DESC"
    rows = conn.execute(query, params).fetchall()
    conn.close()

    customers = [dict(row) for row in rows]
    return jsonify({'success': True, 'data': customers, 'count': len(customers)})

@app.route('/api/customers/<int:customer_id>', methods=['GET'])
def get_customer_details(customer_id):
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db_connection()
    customer = conn.execute("SELECT * FROM customers WHERE id = ?", (customer_id,)).fetchone()
    if not customer:
        conn.close()
        return jsonify({'success': False, 'message': 'Customer not found'}), 404

    readings = conn.execute('''
        SELECT * FROM meter_readings 
        WHERE customer_id = ? 
        ORDER BY reading_date DESC
    ''', (customer_id,)).fetchall()

    bills = conn.execute('''
        SELECT * FROM bills 
        WHERE customer_id = ? 
        ORDER BY billing_date DESC
    ''', (customer_id,)).fetchall()
    conn.close()

    return jsonify({
        'success': True,
        'customer': dict(customer),
        'readings': [dict(r) for r in readings],
        'bills': [dict(b) for b in bills]
    })

@app.route('/api/customers', methods=['POST'])
def add_customer():
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    data = request.get_json() or {}
    name = data.get('name', '').strip()
    address = data.get('address', '').strip()
    phone = data.get('phone', '').strip()
    meter_number = data.get('meter_number', '').strip()
    meter_type = data.get('meter_type', '').strip()
    connection_date = data.get('connection_date', '').strip()

    # Validations
    if not name or not address or not phone or not meter_number or not meter_type or not connection_date:
        return jsonify({'success': False, 'message': 'All fields are required.'}), 400

    conn = get_db_connection()

    # Check for duplicate meter number
    existing_meter = conn.execute("SELECT id FROM customers WHERE meter_number = ?", (meter_number,)).fetchone()
    if existing_meter:
        conn.close()
        return jsonify({'success': False, 'message': f'Meter number "{meter_number}" is already registered.'}), 400

    # Auto-generate customer code
    count = conn.execute("SELECT COUNT(*) FROM customers").fetchone()[0]
    customer_code = f"CUST-{1000 + count + 1}"

    cursor = conn.cursor()
    cursor.execute('''
        INSERT INTO customers (customer_code, name, address, phone, meter_number, meter_type, connection_date)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    ''', (customer_code, name, address, phone, meter_number, meter_type, connection_date))
    
    new_id = cursor.lastrowid
    conn.commit()
    conn.close()

    return jsonify({
        'success': True,
        'message': 'Customer registered successfully.',
        'customer_id': new_id,
        'customer_code': customer_code
    }), 210

@app.route('/api/customers/<int:customer_id>', methods=['PUT'])
def update_customer(customer_id):
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    data = request.get_json() or {}
    name = data.get('name', '').strip()
    address = data.get('address', '').strip()
    phone = data.get('phone', '').strip()
    meter_number = data.get('meter_number', '').strip()
    meter_type = data.get('meter_type', '').strip()
    connection_date = data.get('connection_date', '').strip()

    if not name or not address or not phone or not meter_number or not meter_type or not connection_date:
        return jsonify({'success': False, 'message': 'All fields are required.'}), 400

    conn = get_db_connection()
    # Check duplicate meter number for other customers
    existing = conn.execute("SELECT id FROM customers WHERE meter_number = ? AND id != ?", (meter_number, customer_id)).fetchone()
    if existing:
        conn.close()
        return jsonify({'success': False, 'message': f'Meter number "{meter_number}" is already assigned to another customer.'}), 400

    conn.execute('''
        UPDATE customers 
        SET name = ?, address = ?, phone = ?, meter_number = ?, meter_type = ?, connection_date = ?
        WHERE id = ?
    ''', (name, address, phone, meter_number, meter_type, connection_date, customer_id))
    
    # Also update meter number in readings table if changed
    conn.execute("UPDATE meter_readings SET meter_number = ? WHERE customer_id = ?", (meter_number, customer_id))

    conn.commit()
    conn.close()

    return jsonify({'success': True, 'message': 'Customer updated successfully.'})

@app.route('/api/customers/<int:customer_id>', methods=['DELETE'])
def delete_customer(customer_id):
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db_connection()
    conn.execute("DELETE FROM customers WHERE id = ?", (customer_id,))
    conn.commit()
    conn.close()
    return jsonify({'success': True, 'message': 'Customer deleted successfully.'})


# 2. METER READINGS API
@app.route('/api/readings', methods=['GET'])
def get_readings():
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    customer_id = request.args.get('customer_id', '')
    meter = request.args.get('meter', '').strip()
    month = request.args.get('month', '').strip()
    status = request.args.get('status', '').strip()
    search = request.args.get('search', '').strip()

    conn = get_db_connection()
    query = '''
        SELECT r.*, c.name as customer_name, c.customer_code, c.meter_type, b.status as bill_status, b.total_amount
        FROM meter_readings r
        JOIN customers c ON r.customer_id = c.id
        LEFT JOIN bills b ON b.reading_id = r.id
        WHERE 1=1
    '''
    params = []

    if customer_id:
        query += " AND r.customer_id = ?"
        params.append(customer_id)

    if meter:
        query += " AND r.meter_number LIKE ?"
        params.append(f"%{meter}%")

    if month:
        query += " AND r.reading_date LIKE ?"
        params.append(f"{month}%")

    if status:
        query += " AND r.status = ?"
        params.append(status)

    if search:
        query += " AND (c.name LIKE ? OR r.meter_number LIKE ? OR r.reading_code LIKE ?)"
        term = f"%{search}%"
        params.extend([term, term, term])

    query += " ORDER BY r.reading_date DESC, r.id DESC"
    rows = conn.execute(query, params).fetchall()
    conn.close()

    return jsonify({'success': True, 'data': [dict(r) for r in rows]})

@app.route('/api/readings/latest/<int:customer_id>', methods=['GET'])
def get_latest_reading(customer_id):
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db_connection()
    customer = conn.execute("SELECT * FROM customers WHERE id = ?", (customer_id,)).fetchone()
    if not customer:
        conn.close()
        return jsonify({'success': False, 'message': 'Customer not found'}), 404

    latest = conn.execute('''
        SELECT * FROM meter_readings 
        WHERE customer_id = ? 
        ORDER BY reading_date DESC, id DESC LIMIT 1
    ''', (customer_id,)).fetchone()

    conn.close()

    prev_reading = latest['current_reading'] if latest else 0.0
    return jsonify({
        'success': True,
        'customer': dict(customer),
        'latest_reading': dict(latest) if latest else None,
        'suggested_previous_reading': prev_reading
    })

@app.route('/api/readings', methods=['POST'])
def create_reading():
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    data = request.get_json() or {}
    customer_id = data.get('customer_id')
    reading_date = data.get('reading_date', '').strip()
    status = data.get('status', 'Normal').strip()
    notes = data.get('notes', '').strip()

    try:
        previous_reading = float(data.get('previous_reading', 0.0))
        current_reading = float(data.get('current_reading', 0.0))
    except (ValueError, TypeError):
        return jsonify({'success': False, 'message': 'Previous and current readings must be numbers.'}), 400

    if not customer_id or not reading_date:
        return jsonify({'success': False, 'message': 'Customer and Reading Date are required.'}), 400

    # VALIDATION: Prevent current reading being lower than previous reading
    if current_reading < previous_reading:
        return jsonify({
            'success': False, 
            'message': f'Invalid reading: Current reading ({current_reading}) cannot be less than Previous reading ({previous_reading}).'
        }), 400

    units_consumed = round(current_reading - previous_reading, 2)

    # Auto classify high usage status if units > 500
    if units_consumed > 500 and status == 'Normal':
        status = 'High Usage'

    conn = get_db_connection()
    customer = conn.execute("SELECT * FROM customers WHERE id = ?", (customer_id,)).fetchone()
    if not customer:
        conn.close()
        return jsonify({'success': False, 'message': 'Customer not found.'}), 404

    meter_number = customer['meter_number']

    # Generate reading code
    rdg_count = conn.execute("SELECT COUNT(*) FROM meter_readings").fetchone()[0]
    reading_code = f"RDG-{5000 + rdg_count + 1}"

    cursor = conn.cursor()
    cursor.execute('''
        INSERT INTO meter_readings (reading_code, customer_id, meter_number, reading_date, previous_reading, current_reading, units_consumed, status, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', (reading_code, customer_id, meter_number, reading_date, previous_reading, current_reading, units_consumed, status, notes))
    
    reading_id = cursor.lastrowid

    # AUTOMATIC BILL GENERATION
    base_amt, _ = calculate_tariff(units_consumed)
    tax_amt = round(base_amt * 0.05, 2)
    total_amt = round(base_amt + tax_amt, 2)

    bill_count = conn.execute("SELECT COUNT(*) FROM bills").fetchone()[0]
    bill_code = f"BILL-{9000 + bill_count + 1}"

    # Calculate due date: 14 days after reading date
    r_dt = datetime.strptime(reading_date, "%Y-%m-%d")
    due_date = (r_dt.replace(day=r_dt.day) + sqlite3.dbapi2.converters.get('DATE', lambda x: x) if False else (r_dt.timestamp() + 14*86400))
    due_date_str = datetime.fromtimestamp(due_date).strftime("%Y-%m-%d")

    cursor.execute('''
        INSERT INTO bills (bill_code, reading_id, customer_id, billing_date, due_date, previous_reading, current_reading, units_consumed, base_amount, tax_amount, total_amount, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
    ''', (bill_code, reading_id, customer_id, reading_date, due_date_str, previous_reading, current_reading, units_consumed, base_amt, tax_amt, total_amt))

    bill_id = cursor.lastrowid
    conn.commit()
    conn.close()

    return jsonify({
        'success': True,
        'message': f'Meter reading recorded and Bill {bill_code} generated automatically.',
        'reading_id': reading_id,
        'reading_code': reading_code,
        'units_consumed': units_consumed,
        'total_bill': total_amt
    })

@app.route('/api/readings/<int:reading_id>', methods=['DELETE'])
def delete_reading(reading_id):
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db_connection()
    conn.execute("DELETE FROM meter_readings WHERE id = ?", (reading_id,))
    conn.commit()
    conn.close()
    return jsonify({'success': True, 'message': 'Reading deleted successfully.'})


# 3. BILLING API
@app.route('/api/bills', methods=['GET'])
def get_bills():
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    status = request.args.get('status', '').strip()
    month = request.args.get('month', '').strip()
    search = request.args.get('search', '').strip()

    conn = get_db_connection()
    query = '''
        SELECT b.*, c.name as customer_name, c.customer_code, c.meter_number, c.meter_type, c.address
        FROM bills b
        JOIN customers c ON b.customer_id = c.id
        WHERE 1=1
    '''
    params = []

    if status:
        query += " AND b.status = ?"
        params.append(status)

    if month:
        query += " AND b.billing_date LIKE ?"
        params.append(f"{month}%")

    if search:
        query += " AND (c.name LIKE ? OR c.meter_number LIKE ? OR b.bill_code LIKE ?)"
        term = f"%{search}%"
        params.extend([term, term, term])

    query += " ORDER BY b.billing_date DESC, b.id DESC"
    rows = conn.execute(query, params).fetchall()
    conn.close()

    return jsonify({'success': True, 'data': [dict(b) for b in rows]})

@app.route('/api/bills/<int:bill_id>/status', methods=['PUT'])
def update_bill_status(bill_id):
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    data = request.get_json() or {}
    new_status = data.get('status', '').strip()

    if new_status not in ['Paid', 'Pending']:
        return jsonify({'success': False, 'message': 'Status must be "Paid" or "Pending".'}), 400

    conn = get_db_connection()
    today_str = datetime.now().strftime("%Y-%m-%d") if new_status == 'Paid' else None
    
    conn.execute('''
        UPDATE bills 
        SET status = ?, payment_date = ? 
        WHERE id = ?
    ''', (new_status, today_str, bill_id))

    conn.commit()
    conn.close()

    return jsonify({'success': True, 'message': f'Bill status updated to {new_status}.'})

@app.route('/api/bills/<int:bill_id>/invoice', methods=['GET'])
def get_bill_invoice(bill_id):
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db_connection()
    bill = conn.execute('''
        SELECT b.*, c.name as customer_name, c.customer_code, c.meter_number, c.meter_type, c.address, c.phone
        FROM bills b
        JOIN customers c ON b.customer_id = c.id
        WHERE b.id = ?
    ''', (bill_id,)).fetchone()

    conn.close()

    if not bill:
        return jsonify({'success': False, 'message': 'Bill not found'}), 404

    b_dict = dict(bill)
    base_amt, breakdown = calculate_tariff(b_dict['units_consumed'])
    b_dict['tariff_breakdown'] = breakdown

    return jsonify({'success': True, 'invoice': b_dict})


# 4. DASHBOARD STATS API
@app.route('/api/dashboard/stats', methods=['GET'])
def get_dashboard_stats():
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db_connection()

    # Total customers
    total_customers = conn.execute("SELECT COUNT(*) FROM customers").fetchone()[0]

    # Total meters
    total_meters = conn.execute("SELECT COUNT(DISTINCT meter_number) FROM customers").fetchone()[0]

    # Total electricity consumption (kWh)
    total_consumption = conn.execute("SELECT COALESCE(SUM(units_consumed), 0) FROM meter_readings").fetchone()[0]

    # Average consumption
    avg_consumption = conn.execute("SELECT COALESCE(AVG(units_consumed), 0) FROM meter_readings").fetchone()[0]

    # High consumption customers count (>500 units in any reading)
    high_consumers_count = conn.execute("SELECT COUNT(DISTINCT customer_id) FROM meter_readings WHERE units_consumed > 500").fetchone()[0]

    # Current month estimated revenue
    current_month_str = datetime.now().strftime("%Y-%m")
    curr_revenue = conn.execute("SELECT COALESCE(SUM(total_amount), 0) FROM bills WHERE billing_date LIKE ?", (f"{current_month_str}%",)).fetchone()[0]
    
    # If current month has no bills yet, fall back to the latest month in database for realistic display
    if curr_revenue == 0:
        latest_month_row = conn.execute("SELECT SUBSTR(billing_date, 1, 7) as m FROM bills ORDER BY billing_date DESC LIMIT 1").fetchone()
        if latest_month_row:
            latest_month = latest_month_row['m']
            curr_revenue = conn.execute("SELECT COALESCE(SUM(total_amount), 0) FROM bills WHERE billing_date LIKE ?", (f"{latest_month}%",)).fetchone()[0]
            current_month_str = latest_month

    # Recent meter readings (Top 6)
    recent_readings = conn.execute('''
        SELECT r.*, c.name as customer_name, c.customer_code 
        FROM meter_readings r
        JOIN customers c ON r.customer_id = c.id
        ORDER BY r.reading_date DESC, r.id DESC LIMIT 6
    ''').fetchall()

    # Paid vs Pending counts
    paid_count = conn.execute("SELECT COUNT(*) FROM bills WHERE status = 'Paid'").fetchone()[0]
    pending_count = conn.execute("SELECT COUNT(*) FROM bills WHERE status = 'Pending'").fetchone()[0]

    conn.close()

    return jsonify({
        'success': True,
        'stats': {
            'total_customers': total_customers,
            'total_meters': total_meters,
            'total_consumption': round(total_consumption, 1),
            'current_month_revenue': round(curr_revenue, 2),
            'avg_consumption': round(avg_consumption, 1),
            'high_consumers_count': high_consumers_count,
            'current_month': current_month_str,
            'paid_bills': paid_count,
            'pending_bills': pending_count,
            'recent_readings': [dict(r) for r in recent_readings]
        }
    })


# 5. ANALYTICS API
@app.route('/api/analytics', methods=['GET'])
def get_analytics_data():
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db_connection()

    # 1. Monthly consumption trend
    monthly_rows = conn.execute('''
        SELECT SUBSTR(reading_date, 1, 7) as month, SUM(units_consumed) as total_units, AVG(units_consumed) as avg_units
        FROM meter_readings
        GROUP BY month
        ORDER BY month ASC
    ''').fetchall()

    # 2. Daily / Recent readings consumption trend
    daily_rows = conn.execute('''
        SELECT reading_date, SUM(units_consumed) as daily_units
        FROM meter_readings
        GROUP BY reading_date
        ORDER BY reading_date ASC LIMIT 15
    ''').fetchall()

    # 3. Consumption by Customer Meter Type
    type_rows = conn.execute('''
        SELECT c.meter_type, SUM(r.units_consumed) as total_units
        FROM meter_readings r
        JOIN customers c ON r.customer_id = c.id
        GROUP BY c.meter_type
    ''').fetchall()

    # 4. Highest consuming customers (Top 7)
    top_cust_rows = conn.execute('''
        SELECT c.name, SUM(r.units_consumed) as total_units
        FROM meter_readings r
        JOIN customers c ON r.customer_id = c.id
        GROUP BY c.id
        ORDER BY total_units DESC LIMIT 7
    ''').fetchall()

    # 5. Paid vs Pending Bills revenue & count
    bill_status_rows = conn.execute('''
        SELECT status, COUNT(*) as count, SUM(total_amount) as total_revenue
        FROM bills
        GROUP BY status
    ''').fetchall()

    # 6. Monthly Revenue Trend
    revenue_rows = conn.execute('''
        SELECT SUBSTR(billing_date, 1, 7) as month, SUM(total_amount) as total_revenue
        FROM bills
        GROUP BY month
        ORDER BY month ASC
    ''').fetchall()

    conn.close()

    return jsonify({
        'success': True,
        'monthly_consumption': {
            'labels': [r['month'] for r in monthly_rows],
            'data': [round(r['total_units'], 1) for r in monthly_rows],
            'avg_data': [round(r['avg_units'], 1) for r in monthly_rows]
        },
        'daily_consumption': {
            'labels': [r['reading_date'] for r in daily_rows],
            'data': [round(r['daily_units'], 1) for r in daily_rows]
        },
        'consumption_by_type': {
            'labels': [r['meter_type'] for r in type_rows],
            'data': [round(r['total_units'], 1) for r in type_rows]
        },
        'highest_consumers': {
            'labels': [r['name'] for r in top_cust_rows],
            'data': [round(r['total_units'], 1) for r in top_cust_rows]
        },
        'bill_status': {
            'labels': [r['status'] for r in bill_status_rows],
            'counts': [r['count'] for r in bill_status_rows],
            'revenues': [round(r['total_revenue'], 2) for r in bill_status_rows]
        },
        'monthly_revenue': {
            'labels': [r['month'] for r in revenue_rows],
            'data': [round(r['total_revenue'], 2) for r in revenue_rows]
        }
    })


# 6. LOAD PLANNING API
@app.route('/api/load-planning', methods=['GET'])
def get_load_planning():
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db_connection()

    # Overall Metrics
    total_load = conn.execute("SELECT COALESCE(SUM(units_consumed), 0) FROM meter_readings").fetchone()[0]
    avg_load = conn.execute("SELECT COALESCE(AVG(units_consumed), 0) FROM meter_readings").fetchone()[0]
    peak_load = conn.execute("SELECT COALESCE(MAX(units_consumed), 0) FROM meter_readings").fetchone()[0]

    # Evaluate System Load Status based on max/avg parameters
    # Normal: Peak < 1800 units, High: 1800 - 2300 units, Critical: > 2300 units
    if peak_load > 2300:
        load_status = "Critical Load"
        status_color = "danger"
        status_desc = "Grid capacity approaching threshold limits (>2,300 kWh peak). Load shedding or transformer expansion required."
    elif peak_load > 1700:
        load_status = "High Load"
        status_color = "warning"
        status_desc = "Grid experiencing high demand spikes during peak commercial hours. Close monitoring advised."
    else:
        load_status = "Normal Load"
        status_color = "success"
        status_desc = "Grid operations optimal. Total load distribution is within balanced capacity margins."

    # Demand Trend by Month
    monthly_demand = conn.execute('''
        SELECT SUBSTR(reading_date, 1, 7) as month, SUM(units_consumed) as load, MAX(units_consumed) as peak
        FROM meter_readings
        GROUP BY month
        ORDER BY month ASC
    ''').fetchall()

    # Top Heavy Consuming Customers (Grid load hotspots)
    top_heavy = conn.execute('''
        SELECT c.name, c.customer_code, c.meter_number, c.meter_type, c.address, SUM(r.units_consumed) as total_load, MAX(r.units_consumed) as peak_demand
        FROM meter_readings r
        JOIN customers c ON r.customer_id = c.id
        GROUP BY c.id
        ORDER BY total_load DESC LIMIT 6
    ''').fetchall()

    # Area distribution (extracted from address keywords or sample grouping)
    # Simple area grouping based on address substring
    area_rows = conn.execute('''
        SELECT address, SUM(units_consumed) as area_units
        FROM meter_readings r
        JOIN customers c ON r.customer_id = c.id
        GROUP BY c.address
        ORDER BY area_units DESC LIMIT 6
    ''').fetchall()

    conn.close()

    total_load_val = max(1.0, total_load)
    area_distribution = []
    for a in area_rows:
        pct = round((a['area_units'] / total_load_val) * 100, 1)
        area_distribution.append({
            'area': a['address'],
            'units': round(a['area_units'], 1),
            'percentage': pct
        })

    return jsonify({
        'success': True,
        'metrics': {
            'total_load': round(total_load, 1),
            'avg_load': round(avg_load, 1),
            'peak_load': round(peak_load, 1),
            'status': load_status,
            'status_color': status_color,
            'status_desc': status_desc
        },
        'demand_trend': {
            'labels': [m['month'] for m in monthly_demand],
            'load': [round(m['load'], 1) for m in monthly_demand],
            'peak': [round(m['peak'], 1) for m in monthly_demand]
        },
        'top_heavy_consumers': [dict(h) for h in top_heavy],
        'area_distribution': area_distribution
    })


# 7. REPORTS API
@app.route('/api/reports/<report_type>', methods=['GET'])
def get_report_data(report_type):
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db_connection()

    if report_type == 'monthly_consumption':
        rows = conn.execute('''
            SELECT SUBSTR(reading_date, 1, 7) as month, COUNT(DISTINCT customer_id) as active_customers, 
                   COUNT(id) as total_readings, SUM(units_consumed) as total_units, AVG(units_consumed) as avg_units
            FROM meter_readings
            GROUP BY month
            ORDER BY month DESC
        ''').fetchall()
        data = [dict(r) for r in rows]

    elif report_type == 'customer_consumption':
        rows = conn.execute('''
            SELECT c.customer_code, c.name, c.meter_number, c.meter_type, c.address,
                   COUNT(r.id) as readings_count, COALESCE(SUM(r.units_consumed), 0) as total_units,
                   COALESCE(AVG(r.units_consumed), 0) as avg_units
            FROM customers c
            LEFT JOIN meter_readings r ON c.id = r.customer_id
            GROUP BY c.id
            ORDER BY total_units DESC
        ''').fetchall()
        data = [dict(r) for r in rows]

    elif report_type == 'revenue':
        rows = conn.execute('''
            SELECT SUBSTR(billing_date, 1, 7) as month, COUNT(id) as total_bills,
                   SUM(CASE WHEN status = 'Paid' THEN 1 ELSE 0 END) as paid_bills,
                   SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) as pending_bills,
                   SUM(total_amount) as total_revenue,
                   SUM(CASE WHEN status = 'Paid' THEN total_amount ELSE 0 END) as collected_revenue,
                   SUM(CASE WHEN status = 'Pending' THEN total_amount ELSE 0 END) as pending_revenue
            FROM bills
            GROUP BY month
            ORDER BY month DESC
        ''').fetchall()
        data = [dict(r) for r in rows]

    elif report_type == 'pending_bills':
        rows = conn.execute('''
            SELECT b.bill_code, b.billing_date, b.due_date, b.units_consumed, b.total_amount,
                   c.customer_code, c.name as customer_name, c.meter_number, c.phone
            FROM bills b
            JOIN customers c ON b.customer_id = c.id
            WHERE b.status = 'Pending'
            ORDER BY b.due_date ASC
        ''').fetchall()
        data = [dict(r) for r in rows]

    elif report_type == 'high_consumption':
        rows = conn.execute('''
            SELECT r.reading_code, r.reading_date, r.units_consumed, r.status,
                   c.customer_code, c.name as customer_name, c.meter_number, c.meter_type, c.address
            FROM meter_readings r
            JOIN customers c ON r.customer_id = c.id
            WHERE r.units_consumed >= 500
            ORDER BY r.units_consumed DESC
        ''').fetchall()
        data = [dict(r) for r in rows]

    else:
        conn.close()
        return jsonify({'success': False, 'message': 'Invalid report type'}), 400

    conn.close()
    return jsonify({'success': True, 'report_type': report_type, 'data': data})

@app.route('/api/reports/export/<report_type>', methods=['GET'])
def export_report_csv(report_type):
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db_connection()
    output = io.StringIO()
    writer = csv.writer(output)

    if report_type == 'monthly_consumption':
        rows = conn.execute('''
            SELECT SUBSTR(reading_date, 1, 7) as month, COUNT(DISTINCT customer_id), COUNT(id), SUM(units_consumed), AVG(units_consumed)
            FROM meter_readings GROUP BY month ORDER BY month DESC
        ''').fetchall()
        writer.writerow(['Month', 'Active Customers', 'Total Readings', 'Total Consumption (kWh)', 'Avg Consumption (kWh)'])
        for r in rows:
            writer.writerow([r[0], r[1], r[2], round(r[3], 2), round(r[4], 2)])

    elif report_type == 'customer_consumption':
        rows = conn.execute('''
            SELECT c.customer_code, c.name, c.meter_number, c.meter_type, c.address, COUNT(r.id), COALESCE(SUM(r.units_consumed), 0), COALESCE(AVG(r.units_consumed), 0)
            FROM customers c LEFT JOIN meter_readings r ON c.id = r.customer_id GROUP BY c.id ORDER BY SUM(r.units_consumed) DESC
        ''').fetchall()
        writer.writerow(['Customer Code', 'Name', 'Meter Number', 'Meter Type', 'Address', 'Readings Count', 'Total Consumption (kWh)', 'Avg Consumption (kWh)'])
        for r in rows:
            writer.writerow([r[0], r[1], r[2], r[3], r[4], r[5], round(r[6], 2), round(r[7], 2)])

    elif report_type == 'revenue':
        rows = conn.execute('''
            SELECT SUBSTR(billing_date, 1, 7) as month, COUNT(id),
                   SUM(CASE WHEN status = 'Paid' THEN 1 ELSE 0 END),
                   SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END),
                   SUM(total_amount),
                   SUM(CASE WHEN status = 'Paid' THEN total_amount ELSE 0 END),
                   SUM(CASE WHEN status = 'Pending' THEN total_amount ELSE 0 END)
            FROM bills GROUP BY month ORDER BY month DESC
        ''').fetchall()
        writer.writerow(['Month', 'Total Bills', 'Paid Bills', 'Pending Bills', 'Total Billed (₹)', 'Collected (₹)', 'Pending (₹)'])
        for r in rows:
            writer.writerow([r[0], r[1], r[2], r[3], round(r[4], 2), round(r[5] or 0, 2), round(r[6] or 0, 2)])

    elif report_type == 'pending_bills':
        rows = conn.execute('''
            SELECT b.bill_code, c.customer_code, c.name, c.meter_number, c.phone, b.billing_date, b.due_date, b.units_consumed, b.total_amount
            FROM bills b JOIN customers c ON b.customer_id = c.id WHERE b.status = 'Pending' ORDER BY b.due_date ASC
        ''').fetchall()
        writer.writerow(['Bill Code', 'Customer Code', 'Customer Name', 'Meter Number', 'Phone', 'Billing Date', 'Due Date', 'Units Consumed', 'Total Amount (₹)'])
        for r in rows:
            writer.writerow([r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], round(r[8], 2)])

    elif report_type == 'high_consumption':
        rows = conn.execute('''
            SELECT r.reading_code, c.customer_code, c.name, c.meter_number, c.meter_type, r.reading_date, r.units_consumed, r.status
            FROM meter_readings r JOIN customers c ON r.customer_id = c.id WHERE r.units_consumed >= 500 ORDER BY r.units_consumed DESC
        ''').fetchall()
        writer.writerow(['Reading Code', 'Customer Code', 'Customer Name', 'Meter Number', 'Meter Type', 'Reading Date', 'Units Consumed', 'Status'])
        for r in rows:
            writer.writerow([r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7]])

    else:
        conn.close()
        return "Invalid report type", 400

    conn.close()
    
    response = make_response(output.getvalue())
    response.headers["Content-Disposition"] = f"attachment; filename={report_type}_report.csv"
    response.headers["Content-type"] = "text/csv"
    return response


# 8. RESET SAMPLE DATA API
@app.route('/api/settings/reset-data', methods=['POST'])
def reset_sample_data():
    if not is_logged_in():
        return jsonify({'error': 'Unauthorized'}), 401

    try:
        seed_sample_data(force=True)
        return jsonify({'success': True, 'message': 'Sample data reset and database re-seeded successfully.'})
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


if __name__ == '__main__':
    app.run(debug=True, host='127.0.0.1', port=5000)
