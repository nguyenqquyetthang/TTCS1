#!/bin/bash
set -e

if [ -x /opt/mssql-tools18/bin/sqlcmd ]; then
	SQLCMD=/opt/mssql-tools18/bin/sqlcmd
elif [ -x /opt/mssql-tools/bin/sqlcmd ]; then
	SQLCMD=/opt/mssql-tools/bin/sqlcmd
else
	echo "sqlcmd not found in container."
	exit 1
fi

echo "Waiting for SQL Server to be ready..."
for i in {1..60}; do
	if "$SQLCMD" -S mssql -U sa -P "$SA_PASSWORD" -C -Q "SELECT 1" > /dev/null 2>&1; then
		echo "SQL Server is ready."
		break
	fi
	sleep 2
done

echo "Applying schema.sql..."
"$SQLCMD" -S mssql -U sa -P "$SA_PASSWORD" -C -i /sql/schema.sql

echo "Applying seed-data.sql..."
"$SQLCMD" -S mssql -U sa -P "$SA_PASSWORD" -C -i /sql/seed-data.sql

echo "MIPD Database initialized with seed data."
