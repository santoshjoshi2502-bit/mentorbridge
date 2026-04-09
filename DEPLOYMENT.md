# MentorBridge v2.0 — Deployment Guide

## What's New in v2.0 (Production Ready)
- ✅ Real-time chat with Socket.io (no more 5s polling)
- ✅ Rate limiting (prevents brute force & abuse)
- ✅ Security headers with Helmet.js
- ✅ Input validation on all auth routes
- ✅ Secure file uploads
- ✅ Compression (faster page loads)
- ✅ Proper error handling
- ✅ Graceful shutdown
- ✅ Production-grade DB schema with indexes
- ✅ Dynamic API URLs (works locally + deployed)
- ✅ .gitignore (credentials protected)
- ✅ Change password endpoint
- ✅ Socket.io typing indicators
- ✅ Message pagination

---

## Step 1: Install Dependencies

```bash
cd backend
npm install
```

---

## Step 2: Setup Database

```bash
mysql -u root -p < db/schema.sql
```

---

## Step 3: Configure Environment

```bash
cp .env.example .env
```

Edit `.env` with your values:
- Set a strong `JWT_SECRET` (min 32 random characters)
- Set your MySQL credentials
- Add Adzuna API keys (free at developer.adzuna.com)
- Add Anthropic API key (free at console.anthropic.com)

Generate a strong JWT secret:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

---

## Step 4: Run Locally

```bash
npm run dev
```

Visit: http://localhost:5000

---

## Step 5: Deploy to Production (Railway - Recommended FREE option)

### Option A: Railway (Easiest - Free tier available)
1. Go to https://railway.app
2. Connect your GitHub account
3. Click "New Project" → "Deploy from GitHub repo"
4. Add environment variables in Railway dashboard (copy from .env)
5. Railway auto-detects Node.js and deploys!
6. Add a MySQL database: "New" → "Database" → "MySQL"

### Option B: Render (Also free)
1. Go to https://render.com
2. Connect GitHub, create "Web Service"
3. Build command: `cd backend && npm install`
4. Start command: `cd backend && node server.js`
5. Add env vars in dashboard

### Option C: Your Own Server (VPS)
```bash
# Install PM2 globally
npm install -g pm2

# Start with PM2 (auto-restart on crash)
cd backend
pm2 start server.js --name mentorbridge

# Auto-start on server reboot
pm2 startup
pm2 save

# View logs
pm2 logs mentorbridge
```

---

## Step 6: Domain & HTTPS (Production)

For a real domain with HTTPS (free):
1. Get a free domain: https://www.freenom.com or buy from GoDaddy
2. Point domain to your server IP
3. Install Nginx as reverse proxy
4. Get free SSL from Let's Encrypt:
```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com
```

Simple Nginx config:
```nginx
server {
    listen 80;
    server_name yourdomain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name yourdomain.com;
    
    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
    
    location / {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

---

## Demo Accounts (Change passwords in production!)

| Role  | Email                     | Password |
|-------|---------------------------|----------|
| Admin | admin@mentorbridge.com    | admin123 |
| Mentor| priya@example.com         | admin123 |
| Mentor| rahul@example.com         | admin123 |

**⚠️ Change all demo passwords after first login!**

---

## API Endpoints Summary

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/auth/register | Register |
| POST | /api/auth/login | Login |
| GET | /api/auth/me | Get current user |
| PUT | /api/auth/change-password | Change password |
| GET | /api/health | Server health check |
| GET | /api/mentors/match | AI mentor matching |
| GET | /api/adzuna/internships | Live India jobs |
| POST | /api/chatbot/message | MentorBot AI |

---

## Security Checklist Before Going Live

- [ ] Changed JWT_SECRET to a strong random value
- [ ] Changed all demo account passwords
- [ ] Set NODE_ENV=production in .env
- [ ] .env is in .gitignore (never in Git!)
- [ ] HTTPS is configured
- [ ] Set CLIENT_URL to your actual domain in .env
- [ ] Database has a dedicated user (not root)
- [ ] PM2 is configured for auto-restart

---

*Built by Santosh · SAGE University Indore · B.Tech CSE Semester VI*
