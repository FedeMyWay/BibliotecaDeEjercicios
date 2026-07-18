require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;

// Configuración de la conexión a PostgreSQL
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.connect((err, client, release) => {
  if (err) {
    console.error('Error al conectar con la base de datos:', err.stack);
  } else {
    console.log('Conexión exitosa a la base de datos PostgreSQL.');
    release();
  }
});

// Middlewares
app.use(cors()); // Permite que tu HTML local consuma la API
app.use(express.json());
app.use((req, res, next) => {
  res.setHeader('Content-Type', 'application/json');
  next();
});

// --- RUTAS DE LA API ---

app.get('/exercises/random', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM exercises ORDER BY RANDOM() LIMIT 1');
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Exercise not found" });
    }
    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.get('/categories', async (req, res) => {
  try {
    const result = await pool.query('SELECT DISTINCT category FROM exercises WHERE category IS NOT NULL ORDER BY category ASC');
    res.json(result.rows.map(row => row.category));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.get('/body-parts', async (req, res) => {
  try {
    const result = await pool.query('SELECT DISTINCT body_part FROM exercises WHERE body_part IS NOT NULL ORDER BY body_part ASC');
    res.json(result.rows.map(row => row.body_part));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.get('/equipment', async (req, res) => {
  try {
    const result = await pool.query('SELECT DISTINCT equipment FROM exercises WHERE equipment IS NOT NULL ORDER BY equipment ASC');
    res.json(result.rows.map(row => row.equipment));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.get('/exercises/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM exercises WHERE id = $1', [id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Exercise not found" });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.get('/exercises', async (req, res) => {
  try {
    const pageStr = req.query.page || '1';
    const limitStr = req.query.limit || '50';
    
    const page = parseInt(pageStr, 10);
    const limit = parseInt(limitStr, 10);

    if (isNaN(page) || page < 1 || isNaN(limit) || limit < 1) {
      return res.status(400).json({ error: "Page and limit must be positive integers." });
    }

    // Límite ampliado a 200 para que coincida con tu interfaz
    const finalLimit = Math.min(limit, 200);
    const offset = (page - 1) * finalLimit;

    const { category, body_part, equipment, muscle_group, target } = req.query;

    let query = 'SELECT * FROM exercises WHERE 1=1';
    let countQuery = 'SELECT COUNT(*) FROM exercises WHERE 1=1';
    const values = [];
    let paramIndex = 1;

    // Lógica actualizada para manejar selecciones múltiples (arrays separados por comas)
    const addFilter = (column, value) => {
      if (value) {
        const terms = value.split(',');
        const conditions = [];
        terms.forEach(term => {
          conditions.push(`${column} ILIKE $${paramIndex}`);
          values.push(`%${term.trim()}%`);
          paramIndex++;
        });
        query += ` AND (${conditions.join(' OR ')})`;
        countQuery += ` AND (${conditions.join(' OR ')})`;
      }
    };

    addFilter('category', category);
    addFilter('body_part', body_part);
    addFilter('equipment', equipment);
    addFilter('muscle_group', muscle_group);
    addFilter('target', target);

    const countResult = await pool.query(countQuery, values);
    const total = parseInt(countResult.rows[0].count, 10);
    const totalPages = Math.ceil(total / finalLimit);

    query += ` ORDER BY id ASC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    const paginatedValues = [...values, finalLimit, offset];

    const result = await pool.query(query, paginatedValues);

    res.json({
      data: result.rows,
      total: total,
      page: page,
      limit: finalLimit,
      totalPages: totalPages
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.use((req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.listen(PORT, () => {
  console.log(`🚀 API REST ejecutándose en http://localhost:${PORT}`);
});