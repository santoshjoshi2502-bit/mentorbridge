// routes/applications.js - Student application management
// FIX: Moved from inline handler in server.js + added withdraw endpoint
const express = require('express');
const router = express.Router();
const db = require('../db/connection');
const { auth, role } = require('../middleware/auth');

// POST /api/applications/mentor - apply to a mentor
router.post('/mentor', auth, role('student'), async (req, res) => {
  const { mentor_id, message } = req.body;
  if (!mentor_id) return res.status(400).json({ error: 'Mentor ID is required' });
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
    console.error('POST /applications/mentor:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/applications/:id - withdraw a pending application
// FIX: Students were previously unable to cancel their own pending applications
router.delete('/:id', auth, role('student'), async (req, res) => {
  try {
    const [apps] = await db.query(
      'SELECT * FROM applications WHERE id=? AND student_id=?',
      [req.params.id, req.user.id]
    );
    if (!apps.length) return res.status(404).json({ error: 'Application not found' });

    const app = apps[0];
    if (app.status !== 'pending') {
      return res.status(400).json({ error: `Cannot withdraw an application that is already ${app.status}` });
    }

    await db.query('DELETE FROM applications WHERE id=?', [req.params.id]);

    res.json({ message: 'Application withdrawn successfully' });
  } catch (err) {
    console.error('DELETE /applications/:id:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
