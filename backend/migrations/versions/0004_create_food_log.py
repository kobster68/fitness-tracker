import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"


def upgrade() -> None:
    op.create_table(
        "meals",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("user_id", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("log_date", sa.Date(), nullable=False),
    )
    op.create_index("ix_meals_user_date", "meals", ["user_id", "log_date"])
    op.create_table(
        "food_log_entries",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("meal_id", sa.BigInteger(), sa.ForeignKey("meals.id", ondelete="CASCADE"), nullable=False),
        sa.Column("food_id", sa.BigInteger(), sa.ForeignKey("foods.id", ondelete="SET NULL")),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("serving_label", sa.String(80), nullable=False),
        sa.Column("serving_grams", sa.Numeric(10, 3), nullable=False),
        sa.Column("calories", sa.Numeric(10, 3), nullable=False),
        sa.Column("protein_grams", sa.Numeric(10, 3), nullable=False),
        sa.Column("carb_grams", sa.Numeric(10, 3), nullable=False),
        sa.Column("fat_grams", sa.Numeric(10, 3), nullable=False),
        sa.Column("amount", sa.Numeric(10, 3), nullable=False),
        sa.Column("unit", sa.String(8), nullable=False),
        sa.CheckConstraint("amount > 0", name="food_log_positive_amount"),
        sa.CheckConstraint("unit IN ('servings', 'grams')", name="food_log_valid_unit"),
    )
    op.create_index("ix_food_log_entries_meal_id", "food_log_entries", ["meal_id"])


def downgrade() -> None:
    op.drop_table("food_log_entries")
    op.drop_table("meals")
