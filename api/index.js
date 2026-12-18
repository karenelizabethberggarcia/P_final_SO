const express = require('express');
const { Pool } = require('pg');

const app = express();
const pool = new Pool({
  host: process.env.DB_HOST,
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB,
  port: 5432
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', servicio: 'api-node', fecha: new Date().toISOString() });
});

app.get('/db-test', async (req, res) => {
  try {
    const r = await pool.query('SELECT NOW() AS hora, version() AS version');
    res.json({ conexion: 'exitosa', datos: r.rows[0] });
  } catch (e) {
    res.status(500).json({ conexion: 'fallida', error: e.message });
  }
});

app.listen(3000, () => console.log('API escuchando en el puerto 3000'));
