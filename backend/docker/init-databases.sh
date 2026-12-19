#!/bin/sh
set -eu
for password in "$HR_DB_PASSWORD" "$ATTENDANCE_DB_PASSWORD"; do
  case "$password" in ''|*[!a-zA-Z0-9]*) echo 'Database passwords must be alphanumeric' >&2; exit 1;; esac
done
MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot <<SQL
CREATE DATABASE IF NOT EXISTS wfh_hr CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS wfh_attendance CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'wfh_hr'@'%' IDENTIFIED BY '$HR_DB_PASSWORD';
CREATE USER IF NOT EXISTS 'wfh_attendance'@'%' IDENTIFIED BY '$ATTENDANCE_DB_PASSWORD';
GRANT ALL ON wfh_hr.* TO 'wfh_hr'@'%';
GRANT ALL ON wfh_attendance.* TO 'wfh_attendance'@'%';
SQL
