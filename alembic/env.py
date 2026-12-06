import os
import sys
from logging.config import fileConfig

from sqlalchemy import Enum, engine_from_config, inspect, pool, text

from alembic import context
from alembic.autogenerate import compare_metadata
from alembic.util import CommandError

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.core.config import settings
from app.models import load_model_metadata

# this is the Alembic Config object, which provides
# access to the values within the .ini file in use.
config = context.config
config.set_main_option("sqlalchemy.url", settings.database_url.replace("%", "%%"))

# Interpret the config file for Python logging.
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# add your model's MetaData object here
# for 'autogenerate' support
target_metadata = load_model_metadata()


def compare_bootstrap_types(_context, _inspected, _metadata, inspected_type, metadata_type):
    if isinstance(inspected_type, Enum) and isinstance(metadata_type, Enum):
        if inspected_type.enums != metadata_type.enums:
            return True
    return None


def bootstrap_unversioned_database(connection, migration):
    if connection.dialect.name != "postgresql":
        raise CommandError("L'initialisation nécessite PostgreSQL.")
    if len(context.get_head_revisions()) != 1 or context.get_revision_argument() != context.get_head_revision():
        raise CommandError("Utiliser 'alembic upgrade head --tag bootstrap'.")

    connection.execute(text("SELECT pg_advisory_xact_lock(hashtext('forma-ia/alembic-bootstrap'))"))
    if migration.get_current_heads():
        return

    existing_tables = set(inspect(connection).get_table_names()) - {"alembic_version"}
    if not existing_tables:
        connection.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        target_metadata.create_all(connection)
    else:
        differences = compare_metadata(migration, target_metadata)
        if differences:
            raise CommandError(
                "Le schéma existant diffère des modèles. "
                "Vérifier les écarts avant de renseigner la version Alembic."
            )

    # La première révision historique suppose un schéma déjà présent.
    migration.stamp(migration.script, context.get_head_revision())


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode."""
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        bootstrap = context.get_tag_argument() == "bootstrap"
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_server_default=bootstrap,
            compare_type=compare_bootstrap_types if bootstrap else True,
        )

        with context.begin_transaction():
            if bootstrap:
                bootstrap_unversioned_database(connection, context.get_context())
            context.run_migrations()


if context.is_offline_mode():
    if context.get_tag_argument() == "bootstrap":
        raise CommandError("L'initialisation nécessite une connexion PostgreSQL.")
    run_migrations_offline()
else:
    run_migrations_online()
