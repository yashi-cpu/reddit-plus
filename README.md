# Reddit Plus (MERN)

Smart Collections + Multi-Reaction Voting + Drafts & Scheduler on a lean Reddit clone.
Stack: React 18 (Vite), React Router, Axios, Tailwind v4 | Node, Express, Mongoose, node-cron | MongoDB

## Prerequisites
- Node.js 18+ and MongoDB running locally (`mongodb://127.0.0.1:27017`) or a MongoDB Atlas URI in `server/.env`

## Run (from this folder)
```
npm run setup     # installs root, server and client dependencies (once)
npm run seed      # loads sample users and posts (once, re-run to reset)
npm run dev       # starts API on :5000 and web app on :5173
```
Open http://localhost:5173

Use the "Signed in as" dropdown to switch between demo users (alice, bob, charlie).
Scheduled posts are published by a cron job that checks every minute.
