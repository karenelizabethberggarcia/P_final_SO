# Servidor de Aplicaciones Bajo Estrés

Mini-proyecto de **Sistemas Operativos** — Universidad del Valle, sede Tuluá (Ingeniería de Sistemas, 2026-2).
Profesor: Julian Enrique Castro Segura.

**Integrantes:** [COMPLETAR: nombres de los integrantes del grupo]

## 1. Descripción

**Stress Monitor / Laboratorio de Stress** es una aplicación web que genera carga controlada y medible sobre un servidor de aplicaciones multicapa, para estudiar cómo el sistema operativo gestiona procesos y recursos bajo saturación.

Está construida con **Next.js 14 (App Router) y TypeScript**, se conecta a **PostgreSQL 16** con el driver nativo `pg` y se despliega como un servicio más del `docker-compose.yml` del entorno, sin modificar los servicios existentes.

Desde el panel web (`/stress-lab`) se puede:

- Iniciar y detener cada mecanismo de estrés por separado.
- Configurar parámetros (número de conexiones, duración, tamaño del lote, concurrencia).
- Ver en tiempo real métricas del sistema (CPU, RAM, conexiones activas a la base de datos) y un log de eventos.

## 2. Arquitectura

| Servicio | Contenedor | Puerto en el host |
|---|---|---|
| Aplicación de estrés (Next.js 14) | `entorno_stress_app` | 3000 |
| PostgreSQL 16 | `entorno_db` | interno (5432) |
| pgAdmin | `entorno_pgadmin` | 5051 |
| JupyterLab (entrenamiento del modelo de IA) | `entorno_jupyter` | 8889 |

Todos los contenedores comparten los recursos del sistema operativo anfitrión (Linux sobre WSL2), por eso es posible observar la contención de CPU, memoria y disco entre procesos.

## 3. Mecanismos de estrés

| Mecanismo | Qué hace | Recurso que satura | Dónde observarlo |
|---|---|---|---|
| **HTTP Flood** | Inunda de peticiones HTTP concurrentes al servidor web | CPU del proceso `node` (event loop de Next.js) | `htop`, `docker stats` |
| **Query Flood** | Lanza consultas `SELECT` con JOINs y agregaciones pesadas | CPU de los procesos `postgres` | `htop`, `pg_stat_activity` (filas `active`) |
| **Insert Flood** (INSERT masivo) | Inserciones en lotes (batch INSERT) con tamaño configurable | Escritura en disco / WAL de PostgreSQL | `iostat -xz`, `docker stats` (I/O de bloque) |
| **Lock Contention** | Transacciones concurrentes que compiten por la misma fila y mantienen el bloqueo durante N segundos | Bloqueos en PostgreSQL (hilos esperando) | `pg_stat_activity` (`wait_event_type = 'Lock'`), `pg_locks` |
| **Memory** *(adicional)* | Consumo de memoria en el proceso del servidor | RAM | `htop`, `free -h`, `vmstat` |

> [COMPLETAR: describir brevemente, para cada mecanismo, qué hace exactamente el código en `stress-app/lib/stress-engine.ts` (por ejemplo, número de workers, consulta ejecutada, tabla afectada) y los rangos de los parámetros del panel.]

### Tablas usadas

Se crean al inicializar la base de datos: `stress_data`, `stress_categories`, `lock_test` y `metrics_history`.

## 4. Requisitos

- Docker y Docker Compose v2 (probado con Docker 29 y Compose v5).
- Linux o WSL2 con Ubuntu.
- Puertos libres en el host: **3000** (aplicación). Si está ocupado, cambiar el número de la izquierda en `docker-compose.yml` (`'3000:3000'`).
- Mínimo 8 GB de RAM libres para la actividad con el notebook de entrenamiento.

## 5. Instalación y ejecución

```bash
# 1. Clonar el repositorio y cambiar a la rama del proyecto
git clone https://github.com/karenelizabethberggarcia/Contenedor_SO.git
cd Contenedor_SO
git switch app_estres

# 2. Crear el archivo .env a partir del ejemplo (ver sección 6)
cp .env.example .env     # y editar las credenciales

# 3. Construir y levantar la aplicación (y la base de datos de la que depende)
docker compose up -d --build stress-app

# 4. Comprobar que está arriba
docker compose ps stress-app
curl http://localhost:3000/api/health

# 5. Crear las tablas (solo la primera vez)
curl -X POST http://localhost:3000/api/init
```

Abrir el panel en **http://localhost:3000/stress-lab**.

Para levantar todo el entorno (web, API, base de datos, pgAdmin, Jupyter y monitor):

```bash
docker compose up -d
```

### Detener

```bash
docker compose stop stress-app      # solo la aplicación
docker compose down                 # todo el entorno (los datos de PostgreSQL se conservan en el volumen)
```

## 6. Variables de entorno

El archivo `.env` **no se sube al repositorio**. Variables necesarias:

| Variable | Descripción |
|---|---|
| `POSTGRES_USER` | Usuario de PostgreSQL |
| `POSTGRES_PASSWORD` | Contraseña de PostgreSQL |
| `POSTGRES_DB` | Nombre de la base de datos |

El servicio `stress-app` recibe además `DB_HOST=db` desde el `docker-compose.yml`.

## 7. Uso rápido del panel

1. Abrir `/stress-lab`.
2. Ajustar los parámetros del mecanismo (conexiones, duración, tamaño de lote, concurrencia, segundos de bloqueo).
3. Pulsar **Iniciar** / **Ejecutar** y observar las métricas y el log.
4. Pulsar **Detener** para terminar cada mecanismo.

Para el análisis, abrir en paralelo en otras terminales:

```bash
htop
watch -n1 'docker stats --no-stream'
vmstat 2 60 > vmstat_estres.txt
iostat -xz 2 10
```

y consultar PostgreSQL:

```bash
docker exec entorno_db psql -U $POSTGRES_USER -d $POSTGRES_DB -c \
  "SELECT state, count(*) FROM pg_stat_activity GROUP BY state;"

docker exec entorno_db psql -U $POSTGRES_USER -d $POSTGRES_DB -c \
  "SELECT pid, wait_event_type, wait_event, state, left(query,60)
   FROM pg_stat_activity WHERE wait_event_type = 'Lock';"
```

## 8. Estructura del proyecto

```
.
├── docker-compose.yml        # entorno completo, incluye el servicio stress-app
└── stress-app/
    ├── Dockerfile
    ├── app/
    │   ├── page.tsx          # monitor del sistema
    │   ├── stress-lab/       # panel de control de estrés
    │   └── api/              # health, init, metrics, stress
    ├── components/           # componentes del panel y las métricas
    └── lib/
        ├── db.ts             # pool de conexiones a PostgreSQL
        ├── os-monitor.ts     # lectura de métricas del sistema
        └── stress-engine.ts  # lógica de los mecanismos de estrés
```

## 9. Notas y advertencias

- La aplicación **consume muchos recursos a propósito**: no usar en equipos con poca RAM ni en entornos compartidos.
- Antes de cerrar JupyterLab, interrumpir el kernel del notebook.
- El pool de conexiones a PostgreSQL está limitado a 20; las pruebas que superen ese valor esperarán o fallarán por tiempo de espera.
- Ejecutar `/api/init` después de crear la base de datos; sin las tablas, DB Overload y Lock Contention no funcionan.

## 10. Referencias

- Documentación de [htop](https://htop.dev/), `man vmstat`, `man iostat`.
- [Docker Compose](https://docs.docker.com/compose/) y [docker stats](https://docs.docker.com/reference/cli/docker/container/stats/).
- [PostgreSQL: pg_stat_activity](https://www.postgresql.org/docs/16/monitoring-stats.html) y [pg_locks](https://www.postgresql.org/docs/16/view-pg-locks.html).
- [Next.js 14 App Router](https://nextjs.org/docs/14).
