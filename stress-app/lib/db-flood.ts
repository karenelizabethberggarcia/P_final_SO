import { Pool } from 'pg'
import { stressState } from './stress-engine'

let floodPool: Pool | null = null
let runId = 0

const HEAVY_SELECT = `
  SELECT sc.name, COUNT(*) AS total, AVG(LENGTH(sd.random_data)) AS avg_size,
         COUNT(DISTINCT sd.session_id) AS uniq, MAX(md5(sd.random_data)) AS h
  FROM stress_data sd
  JOIN stress_categories sc ON sd.category_id = sc.id
  GROUP BY sc.name
  ORDER BY uniq DESC`

const BATCH_INSERT = `
  INSERT INTO stress_data (session_id, payload, random_data, category_id)
  SELECT gen_random_uuid(), jsonb_build_object('ts', now()), repeat('x', 512), 1 + (g % 5)
  FROM generate_series(1, $1::int) g`

export function startDbFlood(kind: 'select' | 'insert', connections: number, durationSec: number, batchSize = 500) {
  stopDbFlood()
  const id = ++runId
  const pool = new Pool({
    host: process.env.DB_HOST,
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    database: process.env.POSTGRES_DB,
    port: 5432,
    max: connections,
    connectionTimeoutMillis: 10000,
  })
  floodPool = pool
  stressState.db.active = true
  stressState.db.count = 0
  stressState.db.errors = 0
  const endAt = Date.now() + durationSec * 1000

  const loop = async () => {
    while (id === runId && Date.now() < endAt) {
      try {
        if (kind === 'select') await pool.query(HEAVY_SELECT)
        else await pool.query(BATCH_INSERT, [batchSize])
        stressState.db.count++
      } catch {
        stressState.db.errors++
        await new Promise((r) => setTimeout(r, 200))
      }
    }
  }

  Promise.allSettled(Array.from({ length: connections }, loop)).finally(() => {
    if (id === runId) stopDbFlood()
  })
}

export function stopDbFlood() {
  runId++
  stressState.db.active = false
  if (floodPool) {
    floodPool.end().catch(() => {})
    floodPool = null
  }
}
