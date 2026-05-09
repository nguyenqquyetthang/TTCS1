"""
Database Connection — SQL Server connection for MIPD PK Engine.
Uses pyodbc for SQL Server compatibility.
"""

import os
from typing import Optional, List
import logging

# Cố gắng import pyodbc, nếu không có thì cài đặt
try:
    import pyodbc
except ImportError:
    import subprocess
    subprocess.check_call(['pip', 'install', 'pyodbc'])
    import pyodbc

logger = logging.getLogger(__name__)

# ════════════════════════════════════════════════════════════════════

class DatabaseConnection:
    """SQL Server connection manager."""
    
    _instance: Optional['DatabaseConnection'] = None
    _connection: Optional[pyodbc.Connection] = None
    
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance
    
    def __init__(self):
        """Initialize database connection (singleton)."""
        if self._connection is None:
            self._connect()
    
    def _connect(self):
        """Establish connection to SQL Server."""
        try:
            # Connection string cho MS SQL Server trong Docker
            server = os.getenv('DB_SERVER', 'mipd-mssql')
            database = os.getenv('DB_NAME', 'MIPD')
            username = os.getenv('DB_USER', 'sa')
            password = os.getenv('DB_PASSWORD', 'MipdAdmin@2026!')
            port = os.getenv('DB_PORT', '1433')
            preferred_driver = os.getenv('DB_ODBC_DRIVER', '').strip()

            available_drivers = set(pyodbc.drivers())
            if preferred_driver and preferred_driver in available_drivers:
                driver = preferred_driver
            elif 'ODBC Driver 18 for SQL Server' in available_drivers:
                driver = 'ODBC Driver 18 for SQL Server'
            elif 'ODBC Driver 17 for SQL Server' in available_drivers:
                driver = 'ODBC Driver 17 for SQL Server'
            else:
                driver = preferred_driver or 'ODBC Driver 18 for SQL Server'
            
            connection_string = (
                f'Driver={{{driver}}};'
                f'Server={server},{port};'
                f'Database={database};'
                f'UID={username};'
                f'PWD={password};'
                f'Encrypt=yes;'
                f'TrustServerCertificate=yes;'
                f'Connection Timeout=10;'
            )
            
            self._connection = pyodbc.connect(connection_string)
            self._connection.setdecoding(pyodbc.SQL_CHAR, encoding='utf-8')
            self._connection.setdecoding(pyodbc.SQL_WCHAR, encoding='utf-8')
            logger.info(f"✅ Connected to SQL Server: {server}:{port}/{database} via {driver}")
            
        except Exception as e:
            logger.error(f"❌ Database connection failed: {str(e)}")
            raise
    
    def get_connection(self) -> pyodbc.Connection:
        """Get current database connection."""
        if self._connection is None:
            self._connect()
        return self._connection
    
    def execute_query(self, query: str, params: tuple = ()) -> List[dict]:
        """
        Execute SELECT query and return list of dicts.
        
        Args:
            query: SQL query
            params: Query parameters
            
        Returns:
            List of dicts with column names as keys
        """
        try:
            conn = self.get_connection()
            cursor = conn.cursor()
            cursor.execute(query, params)
            
            # Get column names
            columns = [description[0] for description in cursor.description]
            
            # Convert rows to dicts
            rows = []
            for row in cursor.fetchall():
                rows.append(dict(zip(columns, row)))
            
            cursor.close()
            return rows
            
        except Exception as e:
            logger.error(f"Query execution failed: {str(e)}")
            raise
    
    def execute_update(self, query: str, params: tuple = ()) -> int:
        """
        Execute INSERT/UPDATE/DELETE query.
        
        Args:
            query: SQL query
            params: Query parameters
            
        Returns:
            Number of rows affected
        """
        try:
            conn = self.get_connection()
            cursor = conn.cursor()
            cursor.execute(query, params)
            conn.commit()
            affected = cursor.rowcount
            cursor.close()
            return affected
            
        except Exception as e:
            conn.rollback()
            logger.error(f"Update execution failed: {str(e)}")
            raise
    
    def close(self):
        """Close database connection."""
        if self._connection is not None:
            self._connection.close()
            self._connection = None
            logger.info("Database connection closed")

# ════════════════════════════════════════════════════════════════════

def get_db() -> DatabaseConnection:
    """Get database connection instance."""
    return DatabaseConnection()
