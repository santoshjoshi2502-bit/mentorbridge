-- ════════════════════════════════════════════════════════
--  MentorBridge Production Database Schema v2.0
--  Run: mysql -u root -p < schema.sql
-- ════════════════════════════════════════════════════════

CREATE DATABASE IF NOT EXISTS mentorbridge CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE mentorbridge;

-- ── Users ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  role ENUM('student', 'mentor', 'admin') DEFAULT 'student',
  avatar VARCHAR(255),
  is_verified BOOLEAN DEFAULT FALSE,
  is_active BOOLEAN DEFAULT TRUE,
  last_login TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_email (email),
  INDEX idx_role (role)
);

-- ── Students ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS students (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNIQUE NOT NULL,
  skills TEXT,
  interests TEXT,
  domain VARCHAR(100),
  bio TEXT,
  college VARCHAR(150),
  year_of_study INT,
  resume_path VARCHAR(255),
  availability JSON,
  linkedin_url VARCHAR(255),
  github_url VARCHAR(255),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_domain (domain)
);

-- ── Mentors ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mentors (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNIQUE NOT NULL,
  skills TEXT,
  expertise VARCHAR(100),
  domain VARCHAR(100),
  company VARCHAR(150),
  bio TEXT,
  experience_years INT DEFAULT 0,
  rating DECIMAL(3,2) DEFAULT 0.00,
  rating_count INT DEFAULT 0,
  availability JSON,
  max_mentees INT DEFAULT 5,
  current_mentees INT DEFAULT 0,
  linkedin_url VARCHAR(255),
  github_url VARCHAR(255),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_domain (domain),
  INDEX idx_rating (rating)
);

-- ── Internships ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS internships (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  company VARCHAR(150) NOT NULL,
  description TEXT,
  required_skills TEXT,
  domain VARCHAR(100),
  location VARCHAR(100),
  is_remote BOOLEAN DEFAULT TRUE,
  duration VARCHAR(50),
  stipend VARCHAR(50),
  posted_by INT,
  deadline DATE,
  is_active BOOLEAN DEFAULT TRUE,
  views INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (posted_by) REFERENCES users(id),
  INDEX idx_domain (domain),
  INDEX idx_active (is_active),
  INDEX idx_created (created_at)
);

-- ── Applications ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS applications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  mentor_id INT,
  internship_id INT,
  type ENUM('mentor', 'internship') NOT NULL,
  status ENUM('pending', 'accepted', 'rejected') DEFAULT 'pending',
  match_score DECIMAL(5,2) DEFAULT 0,
  message TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (mentor_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (internship_id) REFERENCES internships(id) ON DELETE SET NULL,
  INDEX idx_student (student_id),
  INDEX idx_mentor (mentor_id),
  INDEX idx_status (status)
);

-- ── Messages ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  sender_id INT NOT NULL,
  receiver_id INT NOT NULL,
  content TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_conversation (sender_id, receiver_id),
  INDEX idx_receiver_unread (receiver_id, is_read),
  INDEX idx_created (created_at)
);

-- ── Feedback ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS feedback (
  id INT AUTO_INCREMENT PRIMARY KEY,
  from_user INT NOT NULL,
  to_user INT NOT NULL,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (from_user) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (to_user) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY unique_feedback (from_user, to_user),
  INDEX idx_to_user (to_user)
);

-- ════════════════════════════════════════════════════════
--  Migration: ensure is_active column exists
--  FIX: is_active may be missing if DB was created before v2.0
--  Safe to run multiple times — ALTER COLUMN is idempotent via IGNORE
-- ════════════════════════════════════════════════════════
-- ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE AFTER is_verified;
-- UPDATE users SET is_active = 1 WHERE is_active IS NULL;

-- ════════════════════════════════════════════════════════
--  Sample Data (admin + demo mentors)
--  All passwords = "admin123"
-- ════════════════════════════════════════════════════════

INSERT IGNORE INTO users (name, email, password, role, is_verified) VALUES
('Admin', 'admin@mentorbridge.com', '$2b$10$rQnCfJzqX8yVkLmN3pO7ueKwZ1dBvAoTyHjIs4G6P2MlYc0WxEfRu', 'admin', TRUE),
('Priya Sharma', 'priya@example.com', '$2b$10$rQnCfJzqX8yVkLmN3pO7ueKwZ1dBvAoTyHjIs4G6P2MlYc0WxEfRu', 'mentor', TRUE),
('Rahul Verma', 'rahul@example.com', '$2b$10$rQnCfJzqX8yVkLmN3pO7ueKwZ1dBvAoTyHjIs4G6P2MlYc0WxEfRu', 'mentor', TRUE),
('Ananya Patel', 'ananya@example.com', '$2b$10$rQnCfJzqX8yVkLmN3pO7ueKwZ1dBvAoTyHjIs4G6P2MlYc0WxEfRu', 'mentor', TRUE),
('Vikram Singh', 'vikram@example.com', '$2b$10$rQnCfJzqX8yVkLmN3pO7ueKwZ1dBvAoTyHjIs4G6P2MlYc0WxEfRu', 'mentor', TRUE);

INSERT IGNORE INTO mentors (user_id, skills, expertise, domain, company, bio, experience_years, rating, rating_count, availability, max_mentees) VALUES
(2, 'React,Node.js,MongoDB,JavaScript,CSS,AWS', 'Full Stack Development', 'Web Development', 'TCS', 'Senior developer with 6+ years in MERN stack. Passionate about helping students break into tech.', 6, 4.80, 24, '["Mon","Wed","Fri","Sat"]', 5),
(3, 'Python,Machine Learning,TensorFlow,NLP,Data Science,PyTorch', 'Artificial Intelligence', 'Machine Learning', 'Infosys', 'AI/ML engineer with expertise in NLP and computer vision. Love helping students learn ML.', 5, 4.60, 18, '["Tue","Thu","Sat"]', 4),
(4, 'Flutter,Dart,iOS,Android,Firebase,Kotlin', 'Mobile App Development', 'Mobile Development', 'Wipro', 'Mobile developer specializing in cross-platform apps with Flutter and native Android.', 4, 4.70, 15, '["Mon","Tue","Wed","Thu"]', 6),
(5, 'Java,Spring Boot,Microservices,AWS,Docker,Kubernetes', 'Backend Engineering', 'Backend Development', 'HCL', 'Backend architect experienced in cloud-native microservices. Expert in AWS and DevOps.', 7, 4.50, 21, '["Wed","Fri","Sun"]', 5);

INSERT IGNORE INTO internships (title, company, description, required_skills, domain, location, is_remote, duration, stipend, posted_by, deadline) VALUES
('Full Stack Developer Intern', 'StartupXYZ', 'Build and maintain web features using the MERN stack. Work with senior engineers on production code.', 'React,Node.js,MongoDB,JavaScript', 'Web Development', 'Bangalore', TRUE, '3 months', 'INR 15,000/month', 1, '2025-08-31'),
('ML Research Intern', 'DataLabs India', 'Work on NLP models and data pipelines. Conduct experiments and write research reports.', 'Python,Machine Learning,NLP,TensorFlow', 'Machine Learning', 'Remote', TRUE, '2 months', 'INR 12,000/month', 1, '2025-07-31'),
('Android Developer Intern', 'AppVenture', 'Develop Android features using Flutter. Work on UI/UX implementation and API integration.', 'Flutter,Dart,Firebase,Android', 'Mobile Development', 'Pune', FALSE, '4 months', 'INR 10,000/month', 1, '2025-09-15'),
('Backend Developer Intern', 'CloudSoft', 'Microservices development with Spring Boot. Work on REST APIs, database design, and cloud deployment.', 'Java,Spring Boot,Docker,AWS', 'Backend Development', 'Hyderabad', TRUE, '3 months', 'INR 14,000/month', 1, '2025-08-15'),
('React Frontend Intern', 'WebForge', 'Build responsive UIs with React and TypeScript. Collaborate with design team on component library.', 'React,TypeScript,CSS,JavaScript', 'Web Development', 'Remote', TRUE, '3 months', 'INR 11,000/month', 1, '2025-09-01');
