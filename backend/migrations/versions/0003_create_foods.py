import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"


def upgrade() -> None:
    op.create_table(
        "foods",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("user_id", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("serving_label", sa.String(80)),
        sa.Column("serving_grams", sa.Numeric(10, 3), nullable=False),
        sa.Column("calories", sa.Numeric(10, 3), nullable=False),
        sa.Column("protein_grams", sa.Numeric(10, 3), nullable=False),
        sa.Column("carb_grams", sa.Numeric(10, 3), nullable=False),
        sa.Column("fat_grams", sa.Numeric(10, 3), nullable=False),
        sa.CheckConstraint("serving_grams > 0", name="foods_positive_serving"),
        sa.CheckConstraint(
            "calories >= 0 AND protein_grams >= 0 AND carb_grams >= 0 AND fat_grams >= 0",
            name="foods_nonnegative_nutrition",
        ),
    )
    op.create_index("ix_foods_user_id", "foods", ["user_id"])


def downgrade() -> None:
    op.drop_table("foods")
