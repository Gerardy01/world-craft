# World Craft server

Express, TypeScript, Sequelize and PostgreSQL 17.

## Getting started

```bash
npm install
cp .env.example .env   # then fill in DB_PASSWORD and JWT_SECRET
npm run db:up          # starts PostgreSQL in Docker, on 127.0.0.1:5433
npm run db:migrate
npm run dev            # http://localhost:5002, check /api/health
```

If your user may not use Docker, run `sudo docker compose up -d --wait` instead of `npm run db:up`.
Without SMTP settings, login codes are printed in the server's console.

## API

Everything is under `/api/v1` and answers with `{ status, message, userMessage, data }`, where `userMessage` is an error code. Routes marked 🔒 need `Authorization: Bearer <access token>`.

| Route | Body | Returns |
|---|---|---|
| `POST /account` | `email`, `password` | `verificationToken` and `email`, and emails a code |
| `POST /login` | `identifier` (email or username), `password` | `verificationToken` and `email`, and emails a code |
| `POST /resend-otp` | `verificationToken` | |
| `POST /verify-otp` | `code` (number), `verificationToken` | `accessToken`, and sets the refresh cookie |
| `POST /forgot-password` | `email` | `resetToken`, and emails a code if there is such an account |
| `POST /reset-password` | `code` (number), `resetToken`, `newPassword` | like `/verify-otp`, and signs out all other devices |
| `POST /token` | (refresh cookie) | new `accessToken`, and replaces the refresh cookie |
| `POST /logout` | (refresh cookie) | |
| 🔒 `GET /account/me` | | the account |
| 🔒 `PATCH /account/username` | `username` | the account and a new `accessToken` |

Access tokens last 15 minutes. A refresh token lasts 7 days and is replaced on every use.

## Live connection

Playing goes over [Socket.IO](https://socket.io) on the same port, at `/api/socket`, with the access token as `auth.token`. All messages are in [`src/game/protocol.ts`](src/game/protocol.ts). A player enters a world with `join`, which creates the world if there is none with that name.

The server decides every hit, placement, drop and pickup. It gets positions from the game and only checks that they aren't too fast or outside the world, so it would not notice someone walking through blocks.

Items to equip, and what they do, are in [`src/game/items/equipmentData.ts`](src/game/items/equipmentData.ts). For testing, every player has a dev tool that gives items; `mayUseDevTool` in `src/realtime/WorldRoom.ts` decides who.

Worlds with players in them are kept in memory. Changes to worlds and items are saved together every 5 seconds and when the server stops, so a crash loses at most the last few seconds. This also means that only one server can run on a database at a time.

## Layout

The live part of the server is in `src/realtime`, and the rules of the world in `src/game`. The game has its own copy of those rules: messages (`net/protocol.ts`), sizes, speeds and reach (`config.ts`), and the blocks, items and world in the folders of the same name. **Change both together**, or players see something else than what the server decides.

`routes` → `controller` → `orchestration` (only for what needs several services) → `services` → `repositories` → `models`. The database schema is in `migrations`.
