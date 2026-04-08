import sys
sys.path.append('e:/Projects/KnowYourClass/backend')

import sqlite3
import os

db_path = os.path.join('e:\\', 'Projects', 'KnowYourClass', 'backend', 'student_cache.db')
print("Connecting to:", db_path)

conn = sqlite3.connect(db_path)
conn.execute('DROP TABLE IF EXISTS documents;')
conn.commit()
conn.close()
print("Dropped old documents table.")

from app.core.database import create_tables
create_tables()
print("Recreated tables successfully! The schema is now up to date.")
