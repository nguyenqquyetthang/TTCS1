"""
Validation Repository — persist uploaded validation CSV payloads.
"""

from __future__ import annotations

from typing import Optional
import logging

from db.connection import get_db

logger = logging.getLogger(__name__)


class ValidationRepository:
    """Repository for validation upload persistence."""

    @staticmethod
    def ensure_table() -> None:
        conn = get_db().get_connection()
        cursor = conn.cursor()
        try:
            cursor.execute(
                """
                IF OBJECT_ID('dbo.ValidationUploads', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.ValidationUploads (
                        Id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
                        FileType NVARCHAR(40) NOT NULL,
                        FileName NVARCHAR(255) NOT NULL,
                        CsvContent NVARCHAR(MAX) NOT NULL,
                        CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                    );
                END
                """
            )
            conn.commit()
        finally:
            cursor.close()

    @staticmethod
    def save_upload(file_type: str, file_name: str, csv_content: str) -> Optional[str]:
        try:
            ValidationRepository.ensure_table()
            rows = get_db().execute_query(
                """
                INSERT INTO ValidationUploads (FileType, FileName, CsvContent)
                OUTPUT INSERTED.Id
                VALUES (?, ?, ?)
                """,
                (file_type, file_name, csv_content),
            )
            return str(rows[0]['Id']) if rows else None
        except Exception as e:
            logger.error(f"Error saving validation upload: {str(e)}")
            return None
