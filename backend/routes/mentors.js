// routes/mentors.js - Production Mentor Routes
const express = require('express');
const router = express.Router();
const db = require('../db/connection');
const { auth, role } = require('../middleware/auth');
const { matchMentors } = require('../middleware/matching');
const { body, validationResult } = require('express-validator');

// GET /api/mentors - all verified mentors (with pagination)
router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const offset = (page - 1) * limit;
    const domain = req.query.domain || '';

    let q = `SELECT u.id, u.name, u.email, u.avatar,
              m.skills, m.expertise, m.domain, m.company, m.bio,
              m.experience_years, m.rating, m.rating_count,
              m.availability, m.max_mentees, m.current_mentees, m.linkedin_url
             FROM users u JOIN mentors m ON m.user_id = u.id
             WHERE u.role='mentor' AND u.is_verified=1 AND COALESCE(u.is_active, 1) = 1`;
    const params = [];
    if (domain) { q += ' AND m.domain=?'; params.push(domain); }
    q += ' ORDER BY m.rating DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const [rows] = await db.query(q, params);
    res.json(rows);
  } catch (err) {
    console.error('GET /mentors:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/mentors/match - AI matching (student only)
router.get('/match', auth, role('student'), async (req, res) => {
  try {
    const [[student]] = await db.query(
      'SELECT skills, interests, domain, availability FROM students WHERE user_id=?',
      [req.user.id]
    );
    if (!student) {
      return res.status(404).json({ error: 'Student profile not found. Please complete your profile first.' });
    }
    if (!student.skills || !student.skills.trim()) {
      return res.status(400).json({ error: 'Please add your skills to your profile to get matched mentors.' });
    }
    
    // FIX: use COALESCE for is_active in case column was added after initial DB creation
    const [mentors] = await db.query(
      `SELECT u.id, u.name, u.email, u.avatar,
              m.skills, m.expertise, m.domain, m.company, m.bio,
              m.experience_years, m.rating, m.rating_count,
              m.availability, m.max_mentees, m.current_mentees
       FROM users u JOIN mentors m ON m.user_id = u.id
       WHERE u.role='mentor' AND u.is_verified=1
         AND COALESCE(u.is_active, 1) = 1
         AND m.current_mentees < m.max_mentees
       ORDER BY m.rating DESC
       LIMIT 100`
    );

    const matched = matchMentors(student, mentors);
    res.json({ student_profile: student, matches: matched });
  } catch (err) {
    console.error('GET /mentors/match:', err.message);
    res.status(500).json({ error: 'Matching failed. Please try again.' });
  }
});

// GET /api/mentors/profile (mentor's own profile)
router.get('/profile', auth, role('mentor'), async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT u.id, u.name, u.email, u.avatar, u.is_verified, u.created_at,
              m.skills, m.expertise, m.domain, m.company, m.bio,
              m.experience_years, m.rating, m.rating_count,
              m.availability, m.max_mentees, m.current_mentees, m.linkedin_url, m.github_url
       FROM users u LEFT JOIN mentors m ON m.user_id = u.id WHERE u.id=?`,
      [req.user.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Profile not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/mentors/profile
router.put('/profile', auth, role('mentor'), [
  body('skills').optional().trim().isLength({ max: 500 }),
  body('bio').optional().trim().isLength({ max: 1000 }).withMessage('Bio max 1000 characters'),
  body('experience_years').optional().isInt({ min: 0, max: 50 }).withMessage('Invalid experience years'),
  body('max_mentees').optional().isInt({ min: 1, max: 20 }).withMessage('Max mentees must be 1-20')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg });

  const { skills, expertise, domain, company, bio, experience_years, availability, max_mentees, linkedin_url, github_url } = req.body;
  try {
    const cleanSkills = (skills || '').replace(/[<>'"]/g, '').slice(0, 500);
    let availJSON = null;
    if (availability) {
      try { availJSON = JSON.stringify(Array.isArray(availability) ? availability : JSON.parse(availability)); }
      catch { availJSON = '[]'; }
    }

    await db.query(
      `UPDATE mentors SET skills=?, expertise=?, domain=?, company=?, bio=?,
       experience_years=?, availability=?, max_mentees=?, linkedin_url=?, github_url=? WHERE user_id=?`,
      [cleanSkills, expertise, domain, company, bio, experience_years || 0,
       availJSON, max_mentees || 5, linkedin_url || null, github_url || null, req.user.id]
    );
    res.json({ message: 'Profile updated successfully' });
  } catch (err) {
    console.error('PUT /mentors/profile:', err.message);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// GET /api/mentors/requests
router.get('/requests', auth, role('mentor'), async (req, res) => {
  try {
    const status = req.query.status;
    let q = `SELECT a.*, u.name as student_name, u.email as student_email,
              s.skills as student_skills, s.domain as student_domain, s.college
             FROM applications a
             JOIN users u ON u.id = a.student_id
             LEFT JOIN students s ON s.user_id = a.student_id
             WHERE a.mentor_id=? AND a.type='mentor'`;
    const params = [req.user.id];
    if (status) { q += ' AND a.status=?'; params.push(status); }
    q += ' ORDER BY a.created_at DESC LIMIT 100';

    const [rows] = await db.query(q, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/mentors/requests/:id
router.put('/requests/:id', auth, role('mentor'), async (req, res) => {
  const { status } = req.body;
  if (!['accepted', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Status must be accepted or rejected' });
  }
  try {
    const [apps] = await db.query(
      'SELECT * FROM applications WHERE id=? AND mentor_id=?',
      [req.params.id, req.user.id]
    );
    if (!apps.length) return res.status(404).json({ error: 'Request not found' });
    if (apps[0].status !== 'pending') {
      return res.status(400).json({ error: 'This request has already been responded to' });
    }

    // FIX: Atomic slot check prevents race condition on simultaneous accepts
    if (status === 'accepted') {
      const [slotCheck] = await db.query(
        'UPDATE mentors SET current_mentees=current_mentees+1 WHERE user_id=? AND current_mentees < max_mentees',
        [req.user.id]
      );
      if (slotCheck.affectedRows === 0) {
        return res.status(409).json({ error: 'No mentee slots available. Please increase your max mentees first.' });
      }
    }

    await db.query('UPDATE applications SET status=? WHERE id=?', [status, req.params.id]);

    // FIX: Decrement counter if a previously-accepted request is reversed
    if (status === 'rejected' && apps[0].status === 'accepted') {
      await db.query('UPDATE mentors SET current_mentees=GREATEST(current_mentees-1,0) WHERE user_id=?', [req.user.id]);
    }
    res.json({ message: `Request ${status} successfully` });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/mentors/dashboard-stats
router.get('/dashboard-stats', auth, role('mentor'), async (req, res) => {
  try {
    const [[stats]] = await db.query(
      `SELECT m.current_mentees, m.max_mentees, m.rating, m.rating_count,
              (SELECT COUNT(*) FROM applications WHERE mentor_id=? AND status='pending' AND type='mentor') as pending_requests,
              (SELECT COUNT(*) FROM applications WHERE mentor_id=? AND status='accepted' AND type='mentor') as total_accepted
       FROM mentors m WHERE m.user_id=?`,
      [req.user.id, req.user.id, req.user.id]
    );
    res.json(stats || {});
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/mentors/:id - public mentor profile
router.get('/:id', async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT u.id, u.name, u.avatar,
              m.skills, m.expertise, m.domain, m.company, m.bio,
              m.experience_years, m.rating, m.rating_count, m.linkedin_url
       FROM users u JOIN mentors m ON m.user_id = u.id
       WHERE u.id=? AND u.role='mentor' AND u.is_verified=1`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Mentor not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
