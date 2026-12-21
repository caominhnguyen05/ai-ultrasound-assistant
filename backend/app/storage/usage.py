"""Daily utterance cap: one atomic upsert per accepted upload (D18, D86)."""

from datetime import date

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.storage.models import UsageCounterRow


def take_daily_slot(db: Session, day: date, cap: int) -> bool:
    """Count one utterance for `day` unless the cap is reached. The increment belongs to the
    caller's transaction: it is rolled back together with the utterance row."""
    if cap < 1:
        return False
    statement = insert(UsageCounterRow).values(day=day, utterance_count=1)
    statement = statement.on_conflict_do_update(
        index_elements=[UsageCounterRow.day],
        set_={"utterance_count": UsageCounterRow.utterance_count + 1},
        where=UsageCounterRow.utterance_count < cap,
    ).returning(UsageCounterRow.utterance_count)
    return db.execute(statement).first() is not None
