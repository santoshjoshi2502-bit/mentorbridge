// middleware/matching.js - AI Scoring-Based Matching Algorithm

/**
 * Normalizes a skill string to handle common aliases:
 * e.g. "Node.js" -> "nodejs", "ReactJS" -> "react"
 */
const normalizeSkill = (s) => s
  .toLowerCase()
  .replace(/\.js$/i, 'js')      // node.js -> nodejs
  .replace(/js$/i, '')           // reactjs -> react, nodejs -> node
  .replace(/[.\s-]/g, '')        // strip dots, spaces, hyphens
  .trim();

/**
 * Tokenizes a comma-separated string into a normalized lowercase Set
 * FIX: normalization allows "Node.js" and "nodejs" to match correctly
 */
const toSet = (str) => new Set(
  (str || '').toLowerCase().split(',').map(s => normalizeSkill(s)).filter(Boolean)
);

/**
 * Jaccard similarity between two sets: |A∩B| / |A∪B|
 */
const jaccard = (setA, setB) => {
  if (!setA.size && !setB.size) return 0;
  const intersection = new Set([...setA].filter(x => setB.has(x)));
  const union = new Set([...setA, ...setB]);
  return intersection.size / union.size;
};

/**
 * Cosine-inspired overlap: 2*|A∩B| / (|A|+|B|)
 */
const cosineLike = (setA, setB) => {
  if (!setA.size && !setB.size) return 0;
  const intersection = [...setA].filter(x => setB.has(x)).length;
  return (2 * intersection) / (setA.size + setB.size);
};

/**
 * Availability intersection score
 */
const availabilityScore = (studentAvail, mentorAvail) => {
  try {
    const sSet = new Set((typeof studentAvail === 'string'
      ? JSON.parse(studentAvail) : studentAvail || []).map(d => d.toLowerCase()));
    const mSet = new Set((typeof mentorAvail === 'string'
      ? JSON.parse(mentorAvail) : mentorAvail || []).map(d => d.toLowerCase()));
    if (!sSet.size || !mSet.size) return 0.5; // neutral if unknown
    const common = [...sSet].filter(d => mSet.has(d)).length;
    return Math.min(common / Math.max(sSet.size, mSet.size), 1);
  } catch {
    return 0.5;
  }
};

/**
 * Main matching function
 * Score = (0.4 × Skill Match) + (0.3 × Domain Match) + (0.1 × Mentor Rating)
 *       + (0.1 × Interest Match) + (0.1 × Availability)
 *
 * @param {Object} student - { skills, interests, domain, availability }
 * @param {Array}  mentors - array of mentor objects
 * @returns {Array} sorted mentors with match_score and breakdown
 */
const matchMentors = (student, mentors) => {
  const studentSkills = toSet(student.skills);
  const studentInterests = toSet(student.interests);
  const studentDomain = (student.domain || '').toLowerCase().trim();

  return mentors
    .map(mentor => {
      const mentorSkills = toSet(mentor.skills);
      const mentorDomain = (mentor.domain || mentor.expertise || '').toLowerCase().trim();

      // Skill Match (cosine-like overlap)
      const skillMatch = cosineLike(studentSkills, mentorSkills);

      // Domain Match (exact = 1, partial word overlap, else jaccard)
      let domainMatch = 0;
      if (studentDomain && mentorDomain) {
        if (studentDomain === mentorDomain) {
          domainMatch = 1;
        } else {
          const sWords = new Set(studentDomain.split(/\s+/));
          const mWords = new Set(mentorDomain.split(/\s+/));
          domainMatch = jaccard(sWords, mWords);
        }
      }

      // Mentor Rating (normalized 0–1 from 0–5 scale)
      const ratingNorm = Math.min((parseFloat(mentor.rating) || 0) / 5, 1);

      // Interest Match (Jaccard)
      const interestMatch = jaccard(studentInterests, toSet(mentor.skills + ',' + (mentor.expertise || '')));

      // Availability score
      const avail = availabilityScore(student.availability, mentor.availability);

      // Final weighted score
      const score = (
        0.4 * skillMatch +
        0.3 * domainMatch +
        0.1 * ratingNorm +
        0.1 * interestMatch +
        0.1 * avail
      );

      return {
        ...mentor,
        match_score: parseFloat((score * 100).toFixed(2)),
        breakdown: {
          skill_match: parseFloat((skillMatch * 100).toFixed(1)),
          domain_match: parseFloat((domainMatch * 100).toFixed(1)),
          rating_score: parseFloat((ratingNorm * 100).toFixed(1)),
          interest_match: parseFloat((interestMatch * 100).toFixed(1)),
          availability_score: parseFloat((avail * 100).toFixed(1))
        },
        matched_skills: [...studentSkills].filter(s => mentorSkills.has(s))
      };
    })
    .sort((a, b) => b.match_score - a.match_score);
};

/**
 * Match internships to a student
 */
const matchInternships = (student, internships) => {
  const studentSkills = toSet(student.skills);
  const studentDomain = (student.domain || '').toLowerCase().trim();

  return internships
    .map(intern => {
      const requiredSkills = toSet(intern.required_skills);
      const internDomain = (intern.domain || '').toLowerCase().trim();

      const skillMatch = cosineLike(studentSkills, requiredSkills);
      let domainMatch = 0;
      if (studentDomain && internDomain) {
        domainMatch = studentDomain === internDomain ? 1
          : jaccard(new Set(studentDomain.split(' ')), new Set(internDomain.split(' ')));
      }

      const score = (0.6 * skillMatch + 0.4 * domainMatch) * 100;

      return {
        ...intern,
        match_score: parseFloat(score.toFixed(2)),
        matched_skills: [...studentSkills].filter(s => requiredSkills.has(s))
      };
    })
    .sort((a, b) => b.match_score - a.match_score);
};

module.exports = { matchMentors, matchInternships };
