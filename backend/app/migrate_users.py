from sqlalchemy import text
from app.core.database import engine

migrations = [
    "ALTER TABLE users ADD COLUMN canvas_base_url VARCHAR(512)",
    "ALTER TABLE users ADD COLUMN canvas_access_token VARCHAR(512)",
]

with engine.connect() as conn:
    for sql in migrations:
        col = sql.split("ADD COLUMN")[1].strip().split()[0]
        try:
            conn.execute(text(sql))
            conn.commit()
            print(f"  ✓ Added column: {col}")
        except Exception as e:
            if "duplicate column name" in str(e).lower():
                print(f"  – Skipped (already exists): {col}")
            else:
                raise
print("users table migration complete.")
