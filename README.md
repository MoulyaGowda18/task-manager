# Basecamp — Task Management Web App

A full-stack task management application with user authentication, complete
CRUD for tasks, and real-time updates via WebSockets. Built with Node.js/Express,
SQLite, and a dependency-free vanilla JS frontend (no build step required).

## Features

- **Authentication & authorization** — register/login with hashed passwords
  (bcrypt) and JWT-based session tokens. All task routes are protected;
  every user only sees their own tasks.
- **CRUD for tasks** — create, read, update, delete, each task has a title,
  description, status (`todo` / `in-progress` / `done`), priority
  (`low` / `medium` / `high`), and due date.
- **Real-time updates** — Socket.io pushes `task:created`, `task:updated`,
  and `task:deleted` events to every open tab/device for that user, so the
  board updates instantly without a page refresh.
- **Responsive design** — three-column board collapses to a single column
  on mobile, with touch-friendly controls.
- **Search & filter** — filter the board by priority or search title/description.

## Tech stack

| Layer     | Choice                                  |
|-----------|------------------------------------------|
| Backend   | Node.js, Express                         |
| Database  | SQLite (`better-sqlite3`, no setup needed) |
| Auth      | JWT + bcrypt                             |
| Real-time | Socket.io                                |
| Frontend  | Vanilla HTML/CSS/JS (no build tooling)   |

## Project structure

```
task-manager/
├── server.js              # Express app + Socket.io setup
├── db.js                  # SQLite connection & schema
├── middleware/auth.js      # JWT verification middleware
├── routes/
│   ├── authRoutes.js       # /api/auth/register, /login, /me
│   └── taskRoutes.js       # /api/tasks CRUD (emits socket events)
├── public/
│   ├── index.html
│   ├── css/style.css
│   └── js/app.js           # frontend logic (auth, CRUD, socket client)
├── package.json
└── .env.example
```

## Getting started

**Requirements:** Node.js 18+

```bash
# 1. Install dependencies
npm install

# 2. Create your .env file
cp .env.example .env
# (optionally edit JWT_SECRET in .env)

# 3. Start the server
npm start
```

Then open **http://localhost:3000** in your browser. The SQLite database
file (`taskmanager.db`) is created automatically on first run — no external
database setup needed.

## How it works

1. **Register or sign in** on the landing screen. A JWT is issued and stored
   in `localStorage`.
2. Every API request sends the token in the `Authorization: Bearer <token>`
   header; `middleware/auth.js` verifies it and attaches the user to `req.user`.
3. On login, the browser also opens a Socket.io connection authenticated with
   the same JWT, and joins a private room (`user:<id>`).
4. Any create/update/delete on the tasks API emits an event into that room,
   so if you have the app open in two tabs (or two devices), changes appear
   in both instantly — that's the real-time piece.
5. The board groups tasks into To do / In progress / Done columns, with
   colored priority indicators and a search + priority filter.

## API reference

| Method | Endpoint             | Description                    | Auth |
|--------|-----------------------|---------------------------------|------|
| POST   | `/api/auth/register`  | Create a new account            | No   |
| POST   | `/api/auth/login`     | Log in, receive a JWT           | No   |
| GET    | `/api/auth/me`        | Get current user                | Yes  |
| GET    | `/api/tasks`          | List tasks (supports `?status=`, `?priority=`, `?search=`) | Yes |
| GET    | `/api/tasks/:id`      | Get a single task               | Yes  |
| POST   | `/api/tasks`          | Create a task                   | Yes  |
| PUT    | `/api/tasks/:id`      | Update a task                   | Yes  |
| DELETE | `/api/tasks/:id`      | Delete a task                   | Yes  |

## Notes for extending this project

- Swap SQLite for Postgres/MySQL by replacing `db.js` — the rest of the app
  only calls `db.prepare(...)`, so an ORM (Prisma/Sequelize) could be dropped
  in with light changes to the routes.
- Task ownership is enforced at the query level (`WHERE user_id = ?`), which
  is also where you'd add team/shared-task support later (e.g. an
  `assignee_id` column and a membership check).
- The frontend has no build step on purpose, so it's easy to read end-to-end
  for a course submission — but it would map cleanly onto React if you need
  component-based state later.
