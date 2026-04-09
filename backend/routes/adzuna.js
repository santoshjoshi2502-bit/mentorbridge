// routes/adzuna.js - Real India Internship Listings via Adzuna API
// Fixed: reads keys dynamically, uses gb endpoint, proper error handling

const express = require('express');
const router = express.Router();
const https = require('https');
const { auth, role } = require('../middleware/auth');
const { matchInternships } = require('../middleware/matching');
const db = require('../db/connection');

const cache = new Map();
const CACHE_TTL = 5 * 60 * 1000;

function getKeys() {
  return {
    id: (process.env.ADZUNA_APP_ID || '').trim(),
    key: (process.env.ADZUNA_APP_KEY || '').trim()
  };
}

function apiConfigured() {
  const { id, key } = getKeys();
  return id.length > 3 && id !== 'your_app_id_here'
      && key.length > 3 && key !== 'your_app_key_here';
}

function fetchAdzuna(path) {
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'api.adzuna.com', path, method: 'GET',
      headers: { 'Accept': 'application/json', 'User-Agent': 'MentorBridge/1.0' }
    }, (res) => {
      let body = '';
      res.on('data', c => body += c);
      res.on('end', () => {
        if (res.statusCode === 401 || res.statusCode === 403) {
          return reject(new Error('Invalid Adzuna API keys (HTTP ' + res.statusCode + '). Check your APP_ID and APP_KEY.'));
        }
        if (res.statusCode !== 200) {
          return reject(new Error('Adzuna returned HTTP ' + res.statusCode));
        }
        try { resolve(JSON.parse(body)); }
        catch(e) { reject(new Error('Adzuna returned invalid response')); }
      });
    });
    req.on('error', e => reject(new Error('Network error: ' + e.message)));
    req.setTimeout(10000, () => { req.destroy(); reject(new Error('Adzuna request timed out')); });
    req.end();
  });
}

function normalize(job) {
  const desc = ((job.description || '') + ' ' + (job.title || '')).toLowerCase();

  const skillList = ['javascript','python','java','react','node.js','angular','vue','mongodb',
    'mysql','postgresql','express','django','flask','spring boot','flutter','dart','android',
    'ios','swift','kotlin','tensorflow','pytorch','machine learning','data science','aws',
    'azure','gcp','docker','kubernetes','git','html','css','typescript','php','sql','linux',
    'figma','power bi','tableau','c++','c#','.net','nlp','deep learning','redis','graphql'];
  const skills = skillList.filter(s => desc.includes(s));

  const domainMap = [
    { kw:['react','angular','vue','html','css','javascript','frontend','web developer'], d:'Web Development' },
    { kw:['machine learning','deep learning','tensorflow','data science','nlp','artificial intelligence'], d:'Machine Learning' },
    { kw:['android','ios','flutter','mobile app','dart','swift','kotlin'], d:'Mobile Development' },
    { kw:['backend','node.js','express','django','spring boot','microservice'], d:'Backend Development' },
    { kw:['devops','docker','kubernetes','aws','azure','cloud','ci/cd'], d:'DevOps' },
    { kw:['data analyst','tableau','power bi','analytics','sql analyst'], d:'Data Science' },
    { kw:['figma','ux design','ui design','product design','wireframe'], d:'UI/UX Design' },
  ];
  let domain = 'Software Development';
  for (const { kw, d } of domainMap) {
    if (kw.some(k => desc.includes(k))) { domain = d; break; }
  }

  const locArea = (job.location && job.location.area) ? job.location.area.filter(Boolean) : [];
  const location = (job.location && job.location.display_name) || locArea.slice(-2).join(', ') || 'India';
  const isRemote = ['remote','work from home','wfh'].some(r => desc.includes(r) || location.toLowerCase().includes(r));

  let stipend = null;
  if (job.salary_min && job.salary_min > 0) {
    const mo = Math.round(job.salary_min / 12 / 1000) * 1000;
    if (mo > 0) stipend = 'INR ' + mo.toLocaleString('en-IN') + '/mo (est.)';
  }

  return {
    id: 'az_' + job.id,
    title: job.title || 'Internship',
    company: (job.company && job.company.display_name) || 'Company',
    description: (job.description || 'See full listing for details.').slice(0, 280) + '...',
    required_skills: skills.slice(0, 8).join(','),
    domain: domain,
    location: location,
    is_remote: isRemote,
    duration: 'See listing',
    stipend: stipend || 'See listing',
    deadline: null,
    source: 'adzuna',
    apply_url: job.redirect_url || null,
    posted_date: job.created ? new Date(job.created).toLocaleDateString('en-IN') : null,
    match_score: 0,
    matched_skills: []
  };
}

// GET /api/adzuna/status
router.get('/status', function(req, res) {
  const { id, key } = getKeys();
  res.json({
    configured: apiConfigured(),
    app_id_preview: id ? id.slice(0,4)+'****' : 'NOT SET',
    app_key_preview: key ? key.slice(0,4)+'****' : 'NOT SET',
    message: apiConfigured() ? 'Adzuna API ready' : 'Keys not configured'
  });
});

// GET /api/adzuna/test
router.get('/test', async function(req, res) {
  if (!apiConfigured()) return res.status(503).json({ error: 'Keys not set', configured: false });
  const { id, key } = getKeys();
  const qs = new URLSearchParams({ app_id: id, app_key: key, results_per_page: '1', what: 'software intern' });
  try {
    const raw = await fetchAdzuna('/v1/api/jobs/gb/search/1?' + qs.toString());
    res.json({ success: true, total: raw.count, sample: raw.results && raw.results[0] ? raw.results[0].title : 'No results' });
  } catch(err) {
    res.status(502).json({ success: false, error: err.message });
  }
});

// GET /api/adzuna/internships
router.get('/internships', async function(req, res) {
  if (!apiConfigured()) {
    return res.status(503).json({ error: 'Adzuna keys not configured', fallback: true });
  }

  const q = (req.query.q || 'software intern').trim();
  const location = req.query.location || '';
  const page = parseInt(req.query.page) || 1;
  const per = parseInt(req.query.results_per_page) || 20;
  const domain = req.query.domain || '';
  const remoteOnly = req.query.remote === 'true';

  const keyword = domain ? (q + ' ' + domain) : q;
  const cacheKey = keyword + '|' + location + '|' + page + '|' + remoteOnly;

  if (cache.has(cacheKey) && (Date.now() - cache.get(cacheKey).ts) < CACHE_TTL) {
    return res.json(cache.get(cacheKey).data);
  }

  const { id, key } = getKeys();
  const qs = new URLSearchParams({
    app_id: id, app_key: key,
    results_per_page: String(per),
    what: remoteOnly ? keyword + ' remote' : keyword,
    sort_by: 'date'
  });

  // Add location if specific city given
  if (location && location !== 'India' && location !== 'remote' && location !== '') {
    qs.set('where', location);
  }

  // Use 'gb' endpoint — best global coverage including India companies
  const path = '/v1/api/jobs/gb/search/' + page + '?' + qs.toString();
  console.log('Adzuna request path:', path.slice(0, 100));

  try {
    const raw = await fetchAdzuna(path);
    const jobs = (raw.results || []).map(normalize);
    const result = { total: raw.count || 0, page: page, jobs: jobs, source: 'adzuna_live' };
    cache.set(cacheKey, { data: result, ts: Date.now() });
    console.log('Adzuna: got', jobs.length, 'jobs, total:', result.total);
    res.json(result);
  } catch(err) {
    console.error('Adzuna error:', err.message);
    res.status(502).json({ error: err.message, fallback: true });
  }
});

// GET /api/adzuna/internships/match
router.get('/internships/match', auth, role('student'), async function(req, res) {
  if (!apiConfigured()) return res.status(503).json({ error: 'Not configured', fallback: true });

  try {
    const [rows] = await db.query('SELECT skills, domain, interests FROM students WHERE user_id=?', [req.user.id]);
    const student = rows && rows[0];
    if (!student || !student.skills) {
      return res.status(400).json({ error: 'Please complete your profile with skills first' });
    }

    const topSkills = student.skills.split(',').slice(0,3).map(function(s){return s.trim();}).join(' ');
    const searchQ = (topSkills || student.domain || 'software') + ' intern';

    const { id, key } = getKeys();
    const qs = new URLSearchParams({
      app_id: id, app_key: key,
      results_per_page: '30',
      what: searchQ,
      sort_by: 'relevance'
    });

    const raw = await fetchAdzuna('/v1/api/jobs/gb/search/1?' + qs.toString());
    const jobs = (raw.results || []).map(normalize);
    const matched = matchInternships(student, jobs);
    res.json({ student_profile: student, total: raw.count || 0, matches: matched });
  } catch(err) {
    console.error('Adzuna match error:', err.message);
    res.status(502).json({ error: err.message, fallback: true });
  }
});

module.exports = router;
