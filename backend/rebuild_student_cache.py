import sys
import os
import time

sys.path.append('e:/Projects/KnowYourClass/backend')

import sqlite3

db_path = os.path.join('e:\\', 'Projects', 'KnowYourClass', 'backend', 'student_cache.db')

for _ in range(5):
    try:
        conn = sqlite3.connect(db_path, timeout=10)
        conn.execute('DROP TABLE IF EXISTS student_cache;')
        conn.commit()
        conn.close()
        print("Dropped student_cache table gracefully.")
        break
    except Exception as e:
        print("Waiting for db lock...", e)
        time.sleep(1)

from app.core.database import create_tables
create_tables()
print("Re-initialized SQLite schema properly.")
