// routes/internships.js - MentorBridge Internship Routes (Fixed)

const express = require('express');
const router = express.Router();
const db = require('../db/connection');
const { auth, role } = require('../middleware/auth');
const { matchInternships } = require('../middleware/matching');

// GET /api/internships - all active internships
router.get('/', async (req, res) => {
  try {
    const { domain, search } = req.query;
    let q = 'SELECT * FROM internships WHERE is_active = 1';
    const params = [];
    if (domain && domain.trim()) { q += ' AND domain = ?'; params.push(domain.trim()); }
    if (search && search.trim()) {
      q += ' AND (title LIKE ? OR company LIKE ? OR required_skills LIKE ?)';
      const s = '%' + search.trim() + '%';
      params.push(s, s, s);
    }
    q += ' ORDER BY created_at DESC';
    const [rows] = await db.query(q, params);
    res.json(rows);
  } catch (err) {
    console.error('GET /internships error:', err.message);
    res.status(500).json({ error: 'Failed to load internships' });
  }
});

// GET /api/internships/match - AI matched (MUST be before /:id)
router.get('/match', auth, role('student'), async (req, res) => {
  try {
    const [rows] = await db.query('SELECT skills, domain, interests FROM students WHERE user_id = ?', [req.user.id]);
    const student = rows[0];
    if (!student) return res.status(404).json({ error: 'Profile not found. Please complete your profile.' });
    if (!student.skills || !student.skills.trim()) return res.status(400).json({ error: 'Please add skills to your profile first.' });

    const [internships] = await db.query('SELECT * FROM internships WHERE is_active = 1');
    if (!internships.length) return res.json([]);

    const matched = matchInternships(student, internships);
    res.json(matched);
  } catch (err) {
    console.error('GET /internships/match error:', err.message);
    res.status(500).json({ error: 'Matching failed. Please try again.' });
  }
});

// GET /api/internships/:id - single internship
router.get('/:id', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM internships WHERE id = ? AND is_active = 1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Internship not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/internships/:id/apply - student applies
router.post('/:id/apply', auth, role('student'), async (req, res) => {
  const { message } = req.body;
  try {
    const [intern] = await db.query('SELECT * FROM internships WHERE id = ? AND is_active = 1', [req.params.id]);
    if (!intern.length) return res.status(404).json({ error: 'Internship not found or no longer active' });

    const [existing] = await db.query(
      "SELECT id FROM applications WHERE student_id = ? AND internship_id = ? AND type = 'internship'",
      [req.user.id, req.params.id]
    );
    if (existing.length) return res.status(409).json({ error: 'You have already applied for this internship' });

    const [result] = await db.query(
      "INSERT INTO applications (student_id, internship_id, type, message, status) VALUES (?, ?, 'internship', ?, 'pending')",
      [req.user.id, req.params.id, message || '']
    );
    res.status(201).json({ message: 'Application submitted successfully!', application_id: result.insertId });
  } catch (err) {
    console.error('POST /internships/:id/apply error:', err.message);
    res.status(500).json({ error: 'Failed to submit application. Please try again.' });
  }
});

// POST /api/internships - admin posts new internship
router.post('/', auth, role('admin'), async (req, res) => {
  const { title, company, description, required_skills, domain, location, is_remote, duration, stipend, deadline } = req.body;
  if (!title || !company || !required_skills) {
    return res.status(400).json({ error: 'Title, company and required skills are required' });
  }
  try {
    const [result] = await db.query(
      `INSERT INTO internships (title, company, description, required_skills, domain, location, is_remote, duration, stipend, posted_by, deadline, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [title.trim(), company.trim(), description || '', required_skills.trim(),
       domain || 'Software Development', location || 'India', is_remote ? 1 : 0,
       duration || 'See listing', stipend || 'See listing', req.user.id, deadline || null]
    );
    res.status(201).json({ message: 'Internship posted successfully!', id: result.insertId });
  } catch (err) {
    console.error('POST /internships error:', err.message);
    res.status(500).json({ error: 'Failed to post internship.' });
  }
});

// DELETE /api/internships/:id - admin removes (soft delete)
router.delete('/:id', auth, role('admin'), async (req, res) => {
  try {
    await db.query('UPDATE internships SET is_active = 0 WHERE id = ?', [req.params.id]);
    res.json({ message: 'Internship removed successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete internship' });
  }
});

module.exports = router;
