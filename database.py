import sqlite3
import os
from datetime import datetime, timedelta
import random

DB_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'database.db')

def get_db_connection():
    conn = sqlite3.connect(DB_FILE)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn

def calculate_tariff(units):
    """
    Calculate electricity bill amount based on tiered tariff structure:
    - 0-100 units: ₹3 per unit
    - 101-200 units: ₹5 per unit
    - 201-500 units: ₹7 per unit
    - Above 500 units: ₹9 per unit
    """
    units = max(0.0, float(units))
    total = 0.0
    breakdown = []

    # Tier 1: 0 - 100
    t1_units = min(units, 100.0)
    if t1_units > 0:
        cost = t1_units * 3.0
        total += cost
        breakdown.append({'tier': '0 - 100 units', 'rate': 3.0, 'units': round(t1_units, 2), 'cost': round(cost, 2)})

    # Tier 2: 101 - 200
    if units > 100.0:
        t2_units = min(units - 100.0, 100.0)
        cost = t2_units * 5.0
        total += cost
        breakdown.append({'tier': '101 - 200 units', 'rate': 5.0, 'units': round(t2_units, 2), 'cost': round(cost, 2)})

    # Tier 3: 201 - 500
    if units > 200.0:
        t3_units = min(units - 200.0, 300.0)
        cost = t3_units * 7.0
        total += cost
        breakdown.append({'tier': '201 - 500 units', 'rate': 7.0, 'units': round(t3_units, 2), 'cost': round(cost, 2)})

    # Tier 4: Above 500
    if units > 500.0:
        t4_units = units - 500.0
        cost = t4_units * 9.0
        total += cost
        breakdown.append({'tier': 'Above 500 units', 'rate': 9.0, 'units': round(t4_units, 2), 'cost': round(cost, 2)})

    return round(total, 2), breakdown

def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()

    # Users table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            name TEXT NOT NULL,
            role TEXT DEFAULT 'Admin',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    # Customers table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS customers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            customer_code TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            address TEXT NOT NULL,
            phone TEXT NOT NULL,
            meter_number TEXT UNIQUE NOT NULL,
            meter_type TEXT NOT NULL,
            connection_date DATE NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    # Meter Readings table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS meter_readings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reading_code TEXT UNIQUE NOT NULL,
            customer_id INTEGER NOT NULL,
            meter_number TEXT NOT NULL,
            reading_date DATE NOT NULL,
            previous_reading REAL NOT NULL,
            current_reading REAL NOT NULL,
            units_consumed REAL NOT NULL,
            status TEXT DEFAULT 'Normal',
            notes TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
        )
    ''')

    # Bills table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS bills (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            bill_code TEXT UNIQUE NOT NULL,
            reading_id INTEGER UNIQUE NOT NULL,
            customer_id INTEGER NOT NULL,
            billing_date DATE NOT NULL,
            due_date DATE NOT NULL,
            previous_reading REAL NOT NULL,
            current_reading REAL NOT NULL,
            units_consumed REAL NOT NULL,
            base_amount REAL NOT NULL,
            tax_amount REAL NOT NULL DEFAULT 0.0,
            total_amount REAL NOT NULL,
            status TEXT DEFAULT 'Pending',
            payment_date DATE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (reading_id) REFERENCES meter_readings(id) ON DELETE CASCADE,
            FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
        )
    ''')

    conn.commit()
    conn.close()
    
    # Check and seed sample data if empty
    seed_sample_data()

def seed_sample_data(force=False):
    conn = get_db_connection()
    cursor = conn.cursor()

    if not force:
        cursor.execute("SELECT COUNT(*) FROM customers")
        if cursor.fetchone()[0] > 0:
            conn.close()
            return

    # Clear existing data if force seed
    cursor.execute("DELETE FROM bills")
    cursor.execute("DELETE FROM meter_readings")
    cursor.execute("DELETE FROM customers")
    cursor.execute("DELETE FROM users")

    # 1. Insert default admin user
    cursor.execute('''
        INSERT INTO users (username, password, name, role)
        VALUES (?, ?, ?, ?)
    ''', ('admin', 'admin123', 'System Administrator', 'Administrator'))

    # 2. Insert 15 realistic customers
    sample_customers = [
        ("CUST-1001", "Rajesh Sharma", "102 Park Avenue, Sector 14, Metro City", "+91 98765 43210", "MTR-8801", "Single Phase Domestic", "2023-01-15"),
        ("CUST-1002", "Priya Verma", "45 Green Heights, MG Road, Metro City", "+91 98123 45678", "MTR-8802", "Single Phase Domestic", "2023-02-10"),
        ("CUST-1003", "Apex Technologies Pvt Ltd", "Tower B, Cyber Tech Park, Phase 2", "+91 98999 11223", "MTR-8803", "Three Phase Commercial", "2022-11-05"),
        ("CUST-1004", "Sunil Malhotra", "78 Sunflower Enclave, Ring Road", "+91 97654 32109", "MTR-8804", "Single Phase Domestic", "2023-03-20"),
        ("CUST-1005", "Anita Roy", "B-12 Royal Apartments, Civil Lines", "+91 96543 21098", "MTR-8805", "Solar Dual-Way", "2023-04-12"),
        ("CUST-1006", "Global Steel Works", "Plot 45, Industrial Zone 3", "+91 95432 10987", "MTR-8806", "Industrial High Load", "2022-08-01"),
        ("CUST-1007", "Vikram Singh", "204 Heritage Villa, Lake Road", "+91 94321 09876", "MTR-8807", "Single Phase Domestic", "2023-05-18"),
        ("CUST-1008", "Meenakshi Sundaram", "12 Temple Street, Sector 7", "+91 93210 98765", "MTR-8808", "Single Phase Domestic", "2023-06-01"),
        ("CUST-1009", "City Supermarket & Mart", "G-04 City Center Mall, Commercial Hub", "+91 92109 87654", "MTR-8809", "Three Phase Commercial", "2022-12-14"),
        ("CUST-10010", "Karan Patel", "56 Ocean View Towers, Marine Drive", "+91 91098 76543", "MTR-8810", "Single Phase Domestic", "2023-07-09"),
        ("CUST-1011", "Deepak Gupta", "89 Orchid Lane, Green Valley", "+91 90987 65432", "MTR-8811", "Single Phase Domestic", "2023-08-15"),
        ("CUST-1012", "Horizon Hospital & Clinic", "10 Sector 22, Healthcare Complex", "+91 98888 77766", "MTR-8812", "Three Phase Commercial", "2022-09-30"),
        ("CUST-1013", "Sanjay Joshi", "33 Palm Avenue, Smart City Phase 1", "+91 97777 66655", "MTR-8813", "Solar Dual-Way", "2023-09-01"),
        ("CUST-1014", "Neha Kapoor", "101 Skyline Residency, Express Highway", "+91 96666 55544", "MTR-8814", "Single Phase Domestic", "2023-10-10"),
        ("CUST-1015", "Precision Textiles Mill", "Building 8, Textile Park, North District", "+91 95555 44433", "MTR-8815", "Industrial High Load", "2022-05-15")
    ]

    customer_ids = []
    for cust in sample_customers:
        cursor.execute('''
            INSERT INTO customers (customer_code, name, address, phone, meter_number, meter_type, connection_date)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        ''', cust)
        customer_ids.append(cursor.lastrowid)

    # 3. Create meter readings and bills for the past 5 months
    # Months: May 2026, June 2026, July 2026, August 2026, September 2026
    months_config = [
        ("2026-05-15", "2026-05-28"),
        ("2026-06-15", "2026-06-28"),
        ("2026-07-15", "2026-07-28"),
        ("2026-08-15", "2026-08-28"),
        ("2026-09-15", "2026-09-28")
    ]

    # Baseline meter initial readings
    base_readings = {
        1: 1200.0, 2: 850.0, 3: 4500.0, 4: 920.0, 5: 640.0,
        6: 18500.0, 7: 1100.0, 8: 730.0, 9: 3800.0, 10: 1450.0,
        11: 910.0, 12: 6200.0, 13: 530.0, 14: 1040.0, 15: 14200.0
    }

    # Target consumption ranges depending on customer meter type
    # Domestic: 120-280 units
    # Commercial: 450-850 units
    # Industrial: 1200-2600 units
    # Solar Dual-Way: 60-150 units

    reading_counter = 5000
    bill_counter = 9000

    for m_idx, (r_date, d_date) in enumerate(months_config):
        for c_idx, cust_id in enumerate(customer_ids):
            c_num = c_idx + 1
            prev_val = base_readings[c_num]
            m_type = sample_customers[c_idx][5]
            
            # Consumption pattern
            if "Industrial" in m_type:
                consumed = random.randint(1400, 2500)
            elif "Commercial" in m_type:
                consumed = random.randint(480, 890)
            elif "Solar" in m_type:
                consumed = random.randint(50, 140)
            else: # Single Phase Domestic
                # Introduce a few high usage customers
                if c_num in [1, 10]:
                    consumed = random.randint(520, 680)
                else:
                    consumed = random.randint(110, 290)

            curr_val = prev_val + consumed
            base_readings[c_num] = curr_val

            # Determine reading status
            status = "Normal"
            if consumed > 500:
                status = "High Usage"
            elif random.random() < 0.08:
                status = "Estimated"

            reading_code = f"RDG-{reading_counter}"
            reading_counter += 1

            cursor.execute('''
                INSERT INTO meter_readings (reading_code, customer_id, meter_number, reading_date, previous_reading, current_reading, units_consumed, status, notes)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ''', (
                reading_code,
                cust_id,
                sample_customers[c_idx][4],
                r_date,
                prev_val,
                curr_val,
                consumed,
                status,
                f"Automated smart meter reading for {r_date[:7]}"
            ))

            reading_id = cursor.lastrowid

            # Calculate Bill
            base_amt, _ = calculate_tariff(consumed)
            tax_amt = round(base_amt * 0.05, 2) # 5% utility surcharge/tax
            total_amt = round(base_amt + tax_amt, 2)

            # Payment status logic (older months mostly Paid, recent month mix of Paid and Pending)
            bill_code = f"BILL-{bill_counter}"
            bill_counter += 1

            if m_idx < 3: # May, June, July
                p_status = "Paid" if random.random() < 0.9 else "Pending"
            elif m_idx == 3: # August
                p_status = "Paid" if random.random() < 0.75 else "Pending"
            else: # September
                p_status = "Pending" if random.random() < 0.65 else "Paid"

            payment_date = (datetime.strptime(r_date, "%Y-%m-%d") + timedelta(days=random.randint(2, 10))).strftime("%Y-%m-%d") if p_status == "Paid" else None

            cursor.execute('''
                INSERT INTO bills (bill_code, reading_id, customer_id, billing_date, due_date, previous_reading, current_reading, units_consumed, base_amount, tax_amount, total_amount, status, payment_date)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ''', (
                bill_code,
                reading_id,
                cust_id,
                r_date,
                d_date,
                prev_val,
                curr_val,
                consumed,
                base_amt,
                tax_amt,
                total_amt,
                p_status,
                payment_date
            ))

    conn.commit()
    conn.close()
    print("Database seeded with sample data successfully.")

if __name__ == '__main__':
    init_db()
