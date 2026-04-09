// routes/admin.js - Production Admin Routes
const express = require('express');
const router = express.Router();
const db = require('../db/connection');
const { auth, role } = require('../middleware/auth');

// ALL admin routes require auth + admin role
router.use(auth, role('admin'));

// GET /api/admin/stats
router.get('/stats', async (req, res) => {
  try {
    const [[{ users }]] = await db.query('SELECT COUNT(*) as users FROM users WHERE is_active=1');
    const [[{ students }]] = await db.query("SELECT COUNT(*) as students FROM users WHERE role='student' AND is_active=1");
    const [[{ mentors }]] = await db.query("SELECT COUNT(*) as mentors FROM users WHERE role='mentor' AND is_active=1");
    const [[{ internships }]] = await db.query('SELECT COUNT(*) as internships FROM internships WHERE is_active=1');
    const [[{ applications }]] = await db.query('SELECT COUNT(*) as applications FROM applications');
    const [[{ pending_mentors }]] = await db.query("SELECT COUNT(*) as pending_mentors FROM users WHERE role='mentor' AND is_verified=0 AND is_active=1");
    const [[{ messages_today }]] = await db.query("SELECT COUNT(*) as messages_today FROM messages WHERE DATE(created_at) = CURDATE()");
    res.json({ users, students, mentors, internships, applications, pending_mentors, messages_today });
  } catch (err) {
    console.error('GET /admin/stats:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/admin/users
router.get('/users', async (req, res) => {
  try {
    const { role: filterRole, search, page = 1 } = req.query;
    const limit = 50;
    const offset = (parseInt(page) - 1) * limit;

    let q = 'SELECT id, name, email, role, is_verified, is_active, created_at FROM users WHERE 1=1';
    const params = [];
    if (filterRole) { q += ' AND role=?'; params.push(filterRole); }
    if (search && search.trim()) {
      q += ' AND (name LIKE ? OR email LIKE ?)';
      const s = `%${search.trim().slice(0, 50)}%`;
      params.push(s, s);
    }
    q += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const [rows] = await db.query(q, params);
    const [[{ total }]] = await db.query('SELECT COUNT(*) as total FROM users');
    res.json({ users: rows, total, page: parseInt(page), limit });
  } catch (err) {
    console.error('GET /admin/users:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/admin/users/:id/verify
router.put('/users/:id/verify', async (req, res) => {
  try {
    const [user] = await db.query('SELECT id, role FROM users WHERE id=?', [req.params.id]);
    if (!user.length) return res.status(404).json({ error: 'User not found' });
    await db.query('UPDATE users SET is_verified=1 WHERE id=?', [req.params.id]);
    res.json({ message: `User verified successfully` });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/admin/users/:id/deactivate
router.put('/users/:id/deactivate', async (req, res) => {
  try {
    if (req.params.id == req.user.id) return res.status(400).json({ error: 'Cannot deactivate your own account' });
    await db.query('UPDATE users SET is_active=0 WHERE id=?', [req.params.id]);
    res.json({ message: 'User deactivated' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/admin/users/:id (soft delete)
router.delete('/users/:id', async (req, res) => {
  try {
    if (req.params.id == req.user.id) return res.status(400).json({ error: 'Cannot delete your own account' });
    // Soft delete
    await db.query('UPDATE users SET is_active=0 WHERE id=?', [req.params.id]);
    res.json({ message: 'User removed successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/admin/applications
router.get('/applications', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = 50;
    const offset = (page - 1) * limit;

    const [rows] = await db.query(
      `SELECT a.*, u1.name as student_name, u2.name as mentor_name,
              i.title as internship_title, i.company as internship_company
       FROM applications a
       JOIN users u1 ON u1.id = a.student_id
       LEFT JOIN users u2 ON u2.id = a.mentor_id
       LEFT JOIN internships i ON i.id = a.internship_id
       ORDER BY a.created_at DESC
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/admin/applications/mentor (also handle from server.js)
router.post('/applications/mentor', auth, role('student'), async (req, res) => {
  const { mentor_id, message } = req.body;
  if (!mentor_id) return res.status(400).json({ error: 'Mentor ID required' });
  try {
    const [existing] = await db.query(
      "SELECT id FROM applications WHERE student_id=? AND mentor_id=? AND type='mentor'",
      [req.user.id, mentor_id]
    );
    if (existing.length) return res.status(409).json({ error: 'Already applied to this mentor' });
    const [result] = await db.query(
      "INSERT INTO applications (student_id, mentor_id, type, message) VALUES (?, ?, 'mentor', ?)",
      [req.user.id, mentor_id, (message || '').slice(0, 1000)]
    );
    res.status(201).json({ message: 'Application sent', id: result.insertId });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/admin/feedback
router.get('/feedback', async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT f.*, u1.name as from_name, u2.name as to_name
       FROM feedback f
       JOIN users u1 ON u1.id = f.from_user
       JOIN users u2 ON u2.id = f.to_user
       ORDER BY f.created_at DESC
       LIMIT 100`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
