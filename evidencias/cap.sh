#!/bin/bash
# Uso: ./cap.sh <escenario>   (ej: ./cap.sh reposo)
S=${1:?Falta el escenario, ej: cap.sh reposo}
APP=${APP:-http://localhost:3000}   # cambia el puerto si docker ps dice otro
cd "$(dirname "$0")" || exit 1

echo "ESCENARIO: $S | $(date '+%F %T')" | tee marca_$S.txt
vmstat 2 30 > vmstat_$S.txt &
iostat -xz 2 10 > iostat_$S.txt &
docker stats --no-stream > docker_stats_$S.txt
free -h > free_$S.txt
uptime > loadavg_$S.txt
docker exec entorno_db psql -U berg -d entorno_db -c "SELECT state, count(*) FROM pg_stat_activity GROUP BY state;" > pg_estados_$S.txt
for i in 1 2 3 4 5; do curl -o /dev/null -s -w '%{http_code} %{time_total}\n' $APP; done > latencia_$S.txt
wait
echo "listo: $S"
