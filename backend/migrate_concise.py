import sqlite3
import os

db_path = os.path.join("e:\\", "Projects", "KnowYourClass", "backend", "student_cache.db")
print("Connecting to DB:", db_path)
conn = sqlite3.connect(db_path)
try:
    conn.execute('ALTER TABLE student_cache ADD COLUMN concise_summary TEXT;')
    print("Added concise_summary to student_cache successfully")
except Exception as e:
    print("Error:", str(e))
conn.commit()
conn.close()
