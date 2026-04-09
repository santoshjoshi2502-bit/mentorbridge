// routes/chatbot.js - MentorBridge AI Chatbot
// Powered by Google Gemini API (gemini-2.0-flash) with smart fallback

const express = require('express');
const router = express.Router();
const https = require('https');
const { auth } = require('../middleware/auth');
const db = require('../db/connection');

// ── Google Gemini key helper ───────────────────────────────────────────────
function getKey() {
  const k = (process.env.GOOGLE_API_KEY || '').trim();
  return k && k.length > 10 && k !== 'your_google_api_key_here' ? k : null;
}

// ── Call Google Gemini API ────────────────────────────────────────────────
// Uses gemini-2.0-flash — fast, free-tier friendly
function callGemini(messages, systemPrompt) {
  return new Promise((resolve, reject) => {
    const key = getKey();
    if (!key) return reject(new Error('no_key'));

    // Convert chat history to Gemini "contents" format
    // Gemini uses "user" / "model" roles (not "assistant")
    const contents = messages.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    }));

    const body = JSON.stringify({
      system_instruction: {
        parts: [{ text: systemPrompt }]
      },
      contents: contents,
      generationConfig: {
        maxOutputTokens: 500,
        temperature: 0.7,
        topP: 0.9
      },
      safetySettings: [
        { category: 'HARM_CATEGORY_HARASSMENT',        threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
        { category: 'HARM_CATEGORY_HATE_SPEECH',       threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
        { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
        { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' }
      ]
    });

    const path = `/v1beta/models/gemini-2.0-flash:generateContent?key=${key}`;

    const req = https.request({
      hostname: 'generativelanguage.googleapis.com',
      path: path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body)
      }
    }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          const p = JSON.parse(data);

          // Handle API-level errors
          if (p.error) return reject(new Error(p.error.message || 'Gemini API error'));

          // Extract text from response
          const text = p.candidates
            && p.candidates[0]
            && p.candidates[0].content
            && p.candidates[0].content.parts
            && p.candidates[0].content.parts[0]
            && p.candidates[0].content.parts[0].text;

          if (text) {
            resolve(text.trim());
          } else {
            // Could be a safety block
            const reason = p.candidates && p.candidates[0] && p.candidates[0].finishReason;
            reject(new Error(reason === 'SAFETY' ? 'safety_block' : 'empty_response'));
          }
        } catch (e) {
          reject(new Error('parse_error'));
        }
      });
    });

    req.on('error', e => reject(new Error('network_error: ' + e.message)));
    req.setTimeout(15000, () => { req.destroy(); reject(new Error('timeout')); });
    req.write(body);
    req.end();
  });
}

// ── System prompt ─────────────────────────────────────────────────────────
const SYSTEM_PROMPT = `You are MentorBot, an AI career assistant for MentorBridge — an AI-powered mentor and internship matching platform built for Indian students.

Your role:
- Help students find internships across India
- Give skill development advice tailored to the Indian tech market
- Explain how the MentorBridge AI matching score works
- Help with resume writing, interview prep, and career guidance
- Be India-specific: mention INR salaries, Indian companies (TCS, Infosys, Wipro, Accenture, startups), Indian job platforms (Internshala, LinkedIn, AngelList)

Tone: Friendly, concise, encouraging. Like a senior student or young professional giving honest advice.
Format: Use bullet points and short paragraphs. Max 3 paragraphs per reply. No excessive formality.
Always be helpful even for general tech questions.`;

// ── Smart fallback responses (work without any API key) ───────────────────
function getFallback(message) {
  const m = (message || '').toLowerCase();

  if (m.includes('hi') || m.includes('hello') || m.includes('hey') || m.includes('namaste')) {
    return "Hello! I am MentorBot, your AI career assistant on MentorBridge!\n\nI can help you with:\n• Finding internships across India\n• Skill development advice for 2025\n• Understanding your mentor match scores\n• Resume building and interview prep\n• Career guidance for Indian tech industry\n\nWhat would you like to know today?";
  }
  if (m.includes('skill') || m.includes('learn') || m.includes('technology') || m.includes('tech')) {
    return "Most in-demand tech skills in India for 2025:\n\n• Web Dev: React, Node.js, Next.js, TypeScript\n• AI/ML: Python, TensorFlow, PyTorch, LangChain\n• Mobile: Flutter, React Native, Kotlin\n• Backend: Java Spring Boot, Django, FastAPI\n• Cloud/DevOps: AWS, Docker, Kubernetes\n\nMy advice: Pick ONE domain, master 2-3 core skills, build 2-3 real projects on GitHub. That is what TCS, Infosys, and startups actually look for — not just certificates!";
  }
  if (m.includes('internship') || m.includes('job') || m.includes('apply') || m.includes('opportunity')) {
    return "How to land a great tech internship in India:\n\n• Where to apply: Use MentorBridge Live Jobs tab, Internshala, LinkedIn, AngelList\n• Stipend range: INR 8,000 to INR 25,000 per month for tech roles\n• Duration: 2 to 6 months is standard\n• Best time to apply: 2-3 months before your target start date\n• What they want: GitHub projects matter more than your CGPA\n\nTip: Complete your MentorBridge profile with all your skills. Our AI will automatically rank the best internships for you!";
  }
  if (m.includes('mentor') || m.includes('match') || m.includes('score')) {
    return "How MentorBridge AI Matching works:\n\nScore = (0.4 x Skill Match) + (0.3 x Domain Match) + (0.1 x Mentor Rating) + (0.1 x Interest Match) + (0.1 x Availability)\n\nTo improve your match score:\n• Add all your skills to My Profile (React, Python, etc.)\n• Set your primary domain (Web Dev, ML, Mobile, etc.)\n• Add your availability days\n• Write a short bio\n\nThen visit Find Mentor to see full score breakdowns for each mentor!";
  }
  if (m.includes('resume') || m.includes('cv') || m.includes('portfolio')) {
    return "Building a strong tech resume for Indian companies:\n\n• Keep it to 1 page only for students\n• Lead with 2-3 GitHub Projects with live links and tech stack\n• Skills section: List languages, frameworks, tools clearly\n• Education: Include CGPA only if above 7.5\n• Extras: Hackathons, open source, certifications add value\n\nPro tip: Upload your resume in My Profile on MentorBridge. Mentors can view it when you send a mentorship request. PDF format works best!";
  }
  if (m.includes('interview') || m.includes('prepare') || m.includes('tips') || m.includes('crack')) {
    return "Interview prep for Indian tech companies:\n\nFor Product Companies (startups and MNCs):\n• Practice DSA on LeetCode — medium level problems\n• Learn System Design basics (for 3rd/4th year students)\n• Prepare 3-4 strong project explanations\n\nFor Service Companies (TCS, Infosys, Wipro):\n• Focus on aptitude and verbal reasoning\n• Know core CS subjects: DBMS, OS, Networks\n• Prepare for HR questions about relocation\n\nMost important: Be able to clearly explain your projects. 'Tell me about your project' is asked in almost every fresher interview!";
  }
  if (m.includes('salary') || m.includes('stipend') || m.includes('pay') || m.includes('ctc')) {
    return "Internship stipends in India (2025 data):\n\n• Service companies (TCS, Infosys, Wipro): INR 10,000 to 15,000 per month\n• Mid-size product companies: INR 15,000 to 30,000 per month\n• Good startups: INR 20,000 to 40,000 per month\n• MNCs (Google, Microsoft, Amazon): INR 60,000 to 1,20,000 per month\n• Remote internships: INR 8,000 to 20,000 per month\n\nFor your first internship, focus on learning and the company name on your resume — that experience pays off much more in the long run!";
  }
  if (m.includes('domain') || m.includes('field') || m.includes('choose') || m.includes('which')) {
    return "Choosing the right tech domain in India:\n\n• Web Development: Most internship openings, easy to start, good for freelancing\n• AI/ML and Data Science: Highest salaries, needs strong Python and math\n• Mobile Development: Flutter is booming, good startup opportunities\n• Backend and Cloud: Stable demand, service companies love this\n• DevOps: Fewer candidates, very high demand, excellent salaries\n\nFor SAGE University students: Start with Web Development (React + Node.js). It is the most versatile and has the highest number of India internships. You can specialize later!";
  }
  if (m.includes('sage') || m.includes('indore') || m.includes('college') || m.includes('btech') || m.includes('university')) {
    return "Making the most of your B.Tech years at SAGE University Indore:\n\n• Year 1-2: Learn one language deeply, pick your domain, code daily\n• Year 3: Build 3 real projects, apply for internships via MentorBridge\n• Year 4: Campus placements, target companies, keep LinkedIn updated\n\nIndore has a growing startup ecosystem. Companies like Infosys BPM, Accenture, and many startups hire from Indore colleges.\n\nFocus on GitHub projects over college events. A recruiter looking at your profile cares more about what you built than what event you organized!";
  }
  if (m.includes('mentorbridge') || m.includes('platform') || m.includes('how does') || m.includes('what is')) {
    return "MentorBridge is an AI-powered mentor and internship matching platform built for Indian students!\n\nKey features:\n• AI Mentor Matching: Get matched with senior professionals based on your skills\n• Live Internship Search: Real job listings from across India via Adzuna\n• Smart Matching Score: Algorithm ranks mentors by skill overlap, domain, and availability\n• Real-time Chat: Message your mentors directly\n• Resume Upload: Share your resume with mentors automatically\n\nTo get started: Complete your profile in My Profile, then visit Find Mentor to see your AI-ranked mentor matches!";
  }

  return "I am MentorBot, your career assistant on MentorBridge!\n\nI can help you with:\n• Internship search tips for India\n• Which tech skills to learn in 2025\n• How mentor matching scores work\n• Resume and portfolio building\n• Interview preparation strategies\n• Salary and stipend information\n• Choosing the right tech domain\n\nJust ask me anything — what is on your mind?";
}

// ── POST /api/chatbot/message ─────────────────────────────────────────────
router.post('/message', auth, async (req, res) => {
  const { message, history = [] } = req.body;
  if (!message || !message.trim()) {
    return res.status(400).json({ error: 'Message is required' });
  }

  const key = getKey();
  if (key) {
    try {
      // Fetch student context to personalise responses
      let context = '';
      try {
        if (req.user.role === 'student') {
          const [rows] = await db.query(
            'SELECT skills, domain, college FROM students WHERE user_id=?',
            [req.user.id]
          );
          const p = rows && rows[0];
          if (p && p.skills) {
            context = ` [Student context — skills: ${p.skills}, domain: ${p.domain || 'not set'}, college: ${p.college || 'SAGE University Indore'}]`;
          }
        }
      } catch (e) { /* non-fatal */ }

      // Build conversation history for Gemini
      const messages = [
        ...history.slice(-8),
        { role: 'user', content: message + context }
      ];

      const reply = await callGemini(messages, SYSTEM_PROMPT);
      return res.json({
        reply,
        timestamp: new Date().toISOString(),
        mode: 'gemini'
      });
    } catch (err) {
      console.error('Gemini API error:', err.message);
      // Fall through to fallback
    }
  }

  // Smart pre-built fallback — always works
  const reply = getFallback(message);
  return res.json({
    reply,
    timestamp: new Date().toISOString(),
    mode: 'fallback',
    fallback: true
  });
});

// ── GET /api/chatbot/status ───────────────────────────────────────────────
router.get('/status', (req, res) => {
  const key = getKey();
  res.json({
    configured: !!key,
    provider: 'Google Gemini',
    model: 'gemini-2.0-flash',
    mode: key ? 'Gemini AI' : 'Smart Demo Mode',
    message: key
      ? 'Google Gemini AI is active'
      : 'Running in demo mode — add GOOGLE_API_KEY to backend/.env for full AI'
  });
});

// ── GET /api/chatbot/suggestions ──────────────────────────────────────────
router.get('/suggestions', (req, res) => {
  res.json({
    suggestions: [
      'How do I improve my chances of getting a good internship?',
      'What skills should I learn for web development in 2025?',
      'How does the mentor matching score work?',
      'What are top tech companies hiring interns in India?',
      'How do I write a good resume for internships?',
      'Which tech domain should I choose?',
      'How can I prepare for a technical interview?',
      'What is a good internship stipend in India?'
    ]
  });
});

module.exports = router;
