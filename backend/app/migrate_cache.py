from app.core.database import engine, Base
from app.models.student_cache import StudentCache
from app.models.user import User  # noqa — registers both models

StudentCache.__table__.drop(engine, checkfirst=True)
Base.metadata.create_all(engine)
print("student_cache recreated with owner_id column")