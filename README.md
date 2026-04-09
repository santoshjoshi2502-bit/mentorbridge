# MentorBridge — AI-Based Skill-Oriented Mentor & Internship Matching System

> A full-stack web application that intelligently matches students with mentors and internship opportunities using a scoring-based AI algorithm.

---

## 🏗 Project Structure

```
mentorbridge/
├── backend/
│   ├── db/
│   │   ├── connection.js        # MySQL connection pool
│   │   └── schema.sql           # Database schema + sample data
│   ├── middleware/
│   │   ├── auth.js              # JWT authentication + role-based access
│   │   └── matching.js          # AI scoring algorithm (core)
│   ├── routes/
│   │   ├── auth.js              # Register / Login / Me
│   │   ├── students.js          # Student profile, resume, applications
│   │   ├── mentors.js           # Mentor profile, AI match, requests
│   │   ├── internships.js       # Browse, apply, AI match
│   │   ├── messages.js          # Chat + feedback/ratings
│   │   └── admin.js             # Admin panel APIs
│   ├── uploads/                 # Resume files stored here
│   ├── .env.example             # Environment config template
│   ├── package.json
│   └── server.js                # Express app entry point
│
└── frontend/
    ├── css/
    │   └── style.css            # Global design system
    ├── js/
    │   └── api.js               # API client, auth helpers, UI utilities
    ├── pages/
    │   ├── login.html           # Sign in / Register
    │   ├── student-dashboard.html
    │   ├── student-profile.html
    │   ├── matching.html        # AI Mentor Matching Results
    │   ├── internships.html     # Internship listings + AI match
    │   ├── messages.html        # Chat system
    │   ├── mentor-dashboard.html
    │   ├── mentor-profile.html
    │   ├── mentor-requests.html
    │   └── admin-dashboard.html
    └── index.html               # Landing page
```

---

## 🚀 Setup Instructions

### Prerequisites
- **Node.js** v16+ 
- **MySQL** v8+ (or MariaDB)
- A modern browser

---

### Step 1: Database Setup

1. Open MySQL Workbench (or your MySQL client)
2. Run the schema file:
```sql
SOURCE /path/to/mentorbridge/backend/db/schema.sql;
```
Or paste the contents of `schema.sql` directly in your MySQL client.

This will:
- Create the `mentorbridge` database
- Create all 7 tables
- Insert sample admin, mentors, and internships

---

### Step 2: Backend Setup

```bash
cd mentorbridge/backend

# Copy environment config
cp .env.example .env

# Edit .env and set your MySQL password:
# DB_PASSWORD=your_mysql_root_password

# Install dependencies
npm install

# Start the server
npm run dev        # Development (with nodemon)
# OR
npm start          # Production
```

Server will start at: **http://localhost:5000**

---

### Step 3: Frontend

The frontend is pure HTML/CSS/JS — no build step needed!

**Option A: Served via Express (simplest)**
The Express server already serves the `frontend/` folder as static files.
Just visit **http://localhost:5000**

**Option B: Live Server (VS Code)**
1. Install "Live Server" extension
2. Right-click `frontend/index.html` → Open with Live Server
3. Change `BASE` in `frontend/js/api.js` if needed

---

## 🔐 Demo Accounts

All passwords: **admin123**

| Role    | Email                      |
|---------|----------------------------|
| Admin   | admin@mentorbridge.com     |
| Mentor  | priya@example.com          |
| Mentor  | rahul@example.com          |
| Mentor  | ananya@example.com         |
| Mentor  | vikram@example.com         |

To register as a student: use the Register form on the login page.

---

## 🤖 AI Matching Algorithm

Located in: `backend/middleware/matching.js`

```
Score = (0.4 × Skill Match)
      + (0.3 × Domain Match)
      + (0.1 × Mentor Rating)
      + (0.1 × Interest Match)
      + (0.1 × Availability)
```

### Techniques Used:
| Factor         | Algorithm              |
|----------------|------------------------|
| Skill Match    | Cosine-like overlap    |
| Domain Match   | Jaccard similarity     |
| Interest Match | Jaccard (skills ∩ interests) |
| Availability   | Set intersection ratio |
| Mentor Rating  | Normalized 0–1 (÷ 5)  |

---

## 📡 API Endpoints

### Auth
| Method | Endpoint          | Description         |
|--------|-------------------|---------------------|
| POST   | /api/auth/register | Register user      |
| POST   | /api/auth/login   | Login + get JWT     |
| GET    | /api/auth/me      | Get current user    |

### Students
| Method | Endpoint                    | Description                |
|--------|-----------------------------|----------------------------|
| GET    | /api/students/profile       | Get student profile        |
| PUT    | /api/students/profile       | Update profile             |
| POST   | /api/students/resume        | Upload resume (multipart)  |
| GET    | /api/students/applications  | My applications            |
| GET    | /api/students/dashboard-stats | Stats                    |

### Mentors
| Method | Endpoint               | Description                    |
|--------|------------------------|--------------------------------|
| GET    | /api/mentors           | All verified mentors           |
| GET    | /api/mentors/match     | AI-matched mentors (student)   |
| GET    | /api/mentors/profile   | Mentor's own profile           |
| PUT    | /api/mentors/profile   | Update profile                 |
| GET    | /api/mentors/requests  | Incoming mentorship requests   |
| PUT    | /api/mentors/requests/:id | Accept/Reject request       |

### Internships
| Method | Endpoint                  | Description             |
|--------|---------------------------|-------------------------|
| GET    | /api/internships          | All active internships  |
| GET    | /api/internships/match    | AI-matched for student  |
| POST   | /api/internships/:id/apply| Apply for internship    |
| POST   | /api/internships          | Post new (admin only)   |

### Messages
| Method | Endpoint              | Description              |
|--------|-----------------------|--------------------------|
| GET    | /api/messages         | List conversations       |
| GET    | /api/messages/:userId | Get messages with a user |
| POST   | /api/messages/:userId | Send a message           |
| POST   | /api/messages/feedback| Submit rating & review   |

### Admin
| Method | Endpoint                      | Description         |
|--------|-------------------------------|---------------------|
| GET    | /api/admin/stats              | Platform statistics |
| GET    | /api/admin/users              | All users           |
| PUT    | /api/admin/users/:id/verify   | Verify a user       |
| DELETE | /api/admin/users/:id          | Delete a user       |
| GET    | /api/admin/applications       | All applications    |

---

## 🎨 Tech Stack

**Frontend:** HTML5 · CSS3 · Vanilla JavaScript · Fetch API  
**Backend:** Node.js · Express.js  
**Database:** MySQL (mysql2 driver with connection pooling)  
**Auth:** JWT (jsonwebtoken) + bcryptjs  
**File Upload:** Multer  
**AI Matching:** Custom scoring engine (cosine + Jaccard)

---

## ✨ Features

- ✅ JWT-based authentication
- ✅ Role-based access control (Student / Mentor / Admin)
- ✅ AI matching algorithm with score breakdown
- ✅ Mentor profile with skills, availability, ratings
- ✅ Internship listings with AI ranking
- ✅ Resume upload (PDF/Word)
- ✅ Real-time-like chat with 5s polling
- ✅ Ratings & reviews system
- ✅ Admin verification panel
- ✅ Responsive design (mobile-friendly)
- ✅ Toast notifications
- ✅ Filter & search across all listings

---

## 🎓 Academic Note

This project demonstrates:
1. **Full-stack web development** with MVC-like architecture
2. **RESTful API design** with proper HTTP methods and status codes
3. **Database normalization** with 7 related tables
4. **Security best practices** — hashed passwords, JWT, role guards
5. **AI/ML concepts** — cosine similarity, Jaccard index, weighted scoring
6. **Real-world features** — file upload, chat, ratings

**Patent Potential:** The multi-factor weighted matching algorithm combining skill vectors, temporal availability sets, and domain ontology could be extended into a novel matching system for academic-to-industry placements.

---

*Built by Santosh · SAGE University Indore · B.Tech CSE Semester VI*
