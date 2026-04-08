import sqlite3

try:
    c = sqlite3.connect(r'e:\\Projects\\KnowYourClass\\backend\\student_cache.db')
    c.execute('ALTER TABLE documents RENAME COLUMN content_text TO topic_summary;')
    c.commit()
    c.close()
    print("Migration successful")
except Exception as e:
    print("Error:", str(e))
