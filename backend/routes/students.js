// routes/students.js - Minimal bulletproof version
const express = require('express');
const router = express.Router();
const db = require('../db/connection');
const { auth, role } = require('../middleware/auth');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// File upload setup
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '../uploads');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, 'resume_' + req.user.id + '_' + Date.now() + ext);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = ['.pdf', '.doc', '.docx'].includes(path.extname(file.originalname).toLowerCase());
    ok ? cb(null, true) : cb(new Error('Only PDF and Word files allowed'));
  }
});

// GET /api/students/profile
router.get('/profile', auth, role('student'), async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT u.id, u.name, u.email, u.avatar, u.created_at,
              s.skills, s.interests, s.domain, s.bio, s.college,
              s.year_of_study, s.resume_path, s.availability
       FROM users u
       LEFT JOIN students s ON s.user_id = u.id
       WHERE u.id = ?`,
      [req.user.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Profile not found' });
    res.json(rows[0]);
  } catch (err) {
    console.error('GET /students/profile error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/students/profile
router.put('/profile', auth, role('student'), async (req, res) => {
  try {
    const skills     = (req.body.skills     || '').toString().slice(0, 500);
    const interests  = (req.body.interests  || '').toString().slice(0, 500);
    const domain     = (req.body.domain     || '').toString().slice(0, 100);
    const bio        = (req.body.bio        || '').toString().slice(0, 1000);
    const college    = (req.body.college    || '').toString().slice(0, 150);
    const name       = (req.body.name       || '').toString().slice(0, 100);

    // Parse year safely
    let yearVal = null;
    if (req.body.year_of_study) {
      const y = parseInt(req.body.year_of_study);
      if (!isNaN(y) && y >= 1 && y <= 6) yearVal = y;
    }

    // Parse availability safely
    let availJSON = '[]';
    try {
      const av = req.body.availability;
      if (Array.isArray(av)) availJSON = JSON.stringify(av);
      else if (typeof av === 'string') availJSON = JSON.stringify(JSON.parse(av));
    } catch(e) { availJSON = '[]'; }

    // Save to students table
    await db.query(
      `UPDATE students
       SET skills=?, interests=?, domain=?, bio=?, college=?, year_of_study=?, availability=?
       WHERE user_id=?`,
      [skills, interests, domain, bio, college, yearVal, availJSON, req.user.id]
    );

    // Update name in users table if provided
    if (name.trim()) {
      await db.query('UPDATE users SET name=? WHERE id=?', [name.trim(), req.user.id]);
    }

    res.json({ message: 'Profile updated successfully' });
  } catch (err) {
    console.error('PUT /students/profile error:', err.message);
    res.status(500).json({ error: 'Failed to save: ' + err.message });
  }
});

// POST /api/students/resume
router.post('/resume', auth, role('student'), (req, res, next) => {
  upload.single('resume')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    next();
  });
}, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  try {
    const filePath = '/uploads/' + req.file.filename;
    await db.query('UPDATE students SET resume_path=? WHERE user_id=?', [filePath, req.user.id]);
    res.json({ message: 'Resume uploaded successfully', path: filePath });
  } catch (err) {
    res.status(500).json({ error: 'Upload failed: ' + err.message });
  }
});

// GET /api/students/applications
router.get('/applications', auth, role('student'), async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT a.*, u.name as mentor_name, m.expertise, m.company,
              i.title as internship_title, i.company as intern_company
       FROM applications a
       LEFT JOIN users u ON u.id = a.mentor_id
       LEFT JOIN mentors m ON m.user_id = a.mentor_id
       LEFT JOIN internships i ON i.id = a.internship_id
       WHERE a.student_id = ?
       ORDER BY a.created_at DESC LIMIT 50`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/students/dashboard-stats
router.get('/dashboard-stats', auth, role('student'), async (req, res) => {
  try {
    const [[profile]]  = await db.query('SELECT skills FROM students WHERE user_id=?', [req.user.id]);
    const [[{ total }]]    = await db.query('SELECT COUNT(*) as total FROM applications WHERE student_id=?', [req.user.id]);
    const [[{ accepted }]] = await db.query("SELECT COUNT(*) as accepted FROM applications WHERE student_id=? AND status='accepted'", [req.user.id]);
    const [[{ pending }]]  = await db.query("SELECT COUNT(*) as pending FROM applications WHERE student_id=? AND status='pending'", [req.user.id]);
    const skillCount = (profile?.skills || '').split(',').filter(Boolean).length;
    res.json({ total_applications: total, accepted, pending, skills_count: skillCount });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
