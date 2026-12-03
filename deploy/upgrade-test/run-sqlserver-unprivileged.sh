#!/bin/sh
M=/home/sandbox/mssql
export LD_LIBRARY_PATH=$M/stub:$M/root/opt/mssql/lib
export ACCEPT_EULA=Y MSSQL_PID=Developer MSSQL_DATA_DIR=$M/data MSSQL_LOG_DIR=$M/log MSSQL_BACKUP_DIR=$M/data MSSQL_MEMORY_LIMIT_MB=1400 HOME=$M
export MSSQL_SA_PASSWORD="$(cat $M/sa.txt)"
exec bwrap --unshare-user --uid 0 --gid 0 --tmpfs / --ro-bind /usr /usr --symlink usr/lib /lib --symlink usr/lib64 /lib64 --symlink usr/bin /bin --ro-bind /etc /etc --proc /proc --dev /dev --bind /home/sandbox /home/sandbox --bind /tmp /tmp --dir /.system --dir /var/opt/mssql $M/root/opt/mssql/bin/sqlservr
