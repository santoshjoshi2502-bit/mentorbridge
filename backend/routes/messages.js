// routes/messages.js - Production messages with Socket.io real-time support
const express = require('express');
const router = express.Router();
const db = require('../db/connection');
const { auth } = require('../middleware/auth');

// GET /api/messages - list all conversations for current user
router.get('/', auth, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT DISTINCT u.id, u.name, u.role, u.avatar,
        (SELECT content FROM messages 
         WHERE (sender_id=u.id AND receiver_id=?) OR (sender_id=? AND receiver_id=u.id) 
         ORDER BY created_at DESC LIMIT 1) as last_message,
        (SELECT created_at FROM messages 
         WHERE (sender_id=u.id AND receiver_id=?) OR (sender_id=? AND receiver_id=u.id) 
         ORDER BY created_at DESC LIMIT 1) as last_time,
        (SELECT COUNT(*) FROM messages WHERE sender_id=u.id AND receiver_id=? AND is_read=0) as unread_count
       FROM messages m
       JOIN users u ON u.id = CASE WHEN m.sender_id=? THEN m.receiver_id ELSE m.sender_id END
       WHERE m.sender_id=? OR m.receiver_id=?
       GROUP BY u.id
       ORDER BY last_time DESC`,
      [req.user.id, req.user.id, req.user.id, req.user.id, req.user.id,
       req.user.id, req.user.id, req.user.id]
    );
    res.json(rows);
  } catch (err) {
    console.error('GET /messages error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// ── FIX: /feedback MUST come before /:userId or Express matches "feedback" as a userId ──

// POST /api/messages/feedback - submit rating
router.post('/feedback', auth, async (req, res) => {
  const { to_user, rating, review } = req.body;
  if (!to_user || !rating) return res.status(400).json({ error: 'User and rating required' });
  if (rating < 1 || rating > 5) return res.status(400).json({ error: 'Rating must be between 1 and 5' });
  if (to_user === req.user.id) return res.status(400).json({ error: 'Cannot rate yourself' });

  try {
    const [existing] = await db.query(
      'SELECT id FROM feedback WHERE from_user=? AND to_user=?',
      [req.user.id, to_user]
    );

    if (existing.length) {
      await db.query(
        'UPDATE feedback SET rating=?, review=? WHERE from_user=? AND to_user=?',
        [rating, (review || '').slice(0, 1000), req.user.id, to_user]
      );
    } else {
      await db.query(
        'INSERT INTO feedback (from_user, to_user, rating, review) VALUES (?,?,?,?)',
        [req.user.id, to_user, rating, (review || '').slice(0, 1000)]
      );
    }

    await db.query(
      `UPDATE mentors SET
         rating = (SELECT ROUND(AVG(rating), 2) FROM feedback WHERE to_user=?),
         rating_count = (SELECT COUNT(*) FROM feedback WHERE to_user=?)
       WHERE user_id=?`,
      [to_user, to_user, to_user]
    );

    res.status(201).json({ message: 'Feedback submitted successfully' });
  } catch (err) {
    console.error('POST /feedback error:', err.message);
    res.status(500).json({ error: 'Failed to submit feedback' });
  }
});

// GET /api/messages/:userId - get conversation with a specific user
router.get('/:userId', auth, async (req, res) => {
  const otherId = parseInt(req.params.userId);
  if (isNaN(otherId)) return res.status(400).json({ error: 'Invalid user ID' });

  const page = parseInt(req.query.page) || 1;
  const limit = 50;
  const offset = (page - 1) * limit;

  try {
    // Verify the other user exists
    const [userCheck] = await db.query('SELECT id FROM users WHERE id=?', [otherId]);
    if (!userCheck.length) return res.status(404).json({ error: 'User not found' });

    const [rows] = await db.query(
      `SELECT m.*, u.name as sender_name
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       WHERE (m.sender_id=? AND m.receiver_id=?) OR (m.sender_id=? AND m.receiver_id=?)
       ORDER BY m.created_at ASC
       LIMIT ? OFFSET ?`,
      [req.user.id, otherId, otherId, req.user.id, limit, offset]
    );

    // Mark messages as read
    await db.query(
      'UPDATE messages SET is_read=1 WHERE sender_id=? AND receiver_id=?',
      [otherId, req.user.id]
    );

    res.json(rows);
  } catch (err) {
    console.error('GET /messages/:userId error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/messages/:userId - send message (REST fallback if Socket.io fails)
router.post('/:userId', auth, async (req, res) => {
  const { content } = req.body;
  const receiverId = parseInt(req.params.userId);

  if (isNaN(receiverId)) return res.status(400).json({ error: 'Invalid user ID' });
  if (!content || !content.trim()) return res.status(400).json({ error: 'Message cannot be empty' });
  if (content.length > 2000) return res.status(400).json({ error: 'Message too long (max 2000 chars)' });
  if (receiverId === req.user.id) return res.status(400).json({ error: 'Cannot send message to yourself' });

  try {
    // Verify receiver exists
    const [userCheck] = await db.query('SELECT id, name FROM users WHERE id=?', [receiverId]);
    if (!userCheck.length) return res.status(404).json({ error: 'Recipient not found' });

    const [result] = await db.query(
      'INSERT INTO messages (sender_id, receiver_id, content) VALUES (?,?,?)',
      [req.user.id, receiverId, content.trim()]
    );

    const messageData = {
      id: result.insertId,
      sender_id: req.user.id,
      receiver_id: receiverId,
      content: content.trim(),
      sender_name: req.user.name,
      created_at: new Date().toISOString(),
      is_read: false
    };

    // Also emit via Socket.io if available (real-time delivery)
    const io = req.app.get('io');
    if (io) {
      io.to(`user:${receiverId}`).emit('new_message', messageData);
    }

    res.status(201).json({ message: 'Sent', data: messageData });
  } catch (err) {
    console.error('POST /messages/:userId error:', err.message);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

module.exports = router;
