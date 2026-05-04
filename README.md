# nook

**nook** is a self-hosted TypeScript monorepo for a private media experience: a **web** client (React + Vite, with optional **Tauri** for desktop), a **mobile** app (Expo / React Native), and a **Hono** API on **Bun** backed by **PostgreSQL** and **Better Auth**. You own your data and your files—including a media MVP that **uploads to S3-compatible storage (e.g. RustFS)**, **transcodes** with **FFmpeg** (AV1 preferred, else HLS/H.264) via **BullMQ** and **Redis**, and **streams** in the browser (session-protected API, **hls.js** where needed).

The repo was initially scaffolded with [Better Fullstack](https://github.com/Marve10s/Better-Fullstack).

## Stack

- **TypeScript** - For type safety and improved developer experience
- **React + Vite** - Client-routed React SPA powered by Vite
- **React Native** - Build mobile apps using React
- **Expo** - Tools for React Native development
- **TailwindCSS** - CSS framework
- **shadcn/ui** - UI components
- **Hono** - Lightweight, performant server framework
- **Bun** - Runtime environment
- **Prisma** - TypeScript-first ORM
- **PostgreSQL** - Database engine
- **Authentication** - Better Auth
- **Biome** - Linting and formatting
- **TanStack Query** - Async state management & data fetching
- **TanStack Table** - Headless table with sorting, filtering & pagination
- **Tauri** - Build native desktop applications
- **RustFS / S3** - Object storage (Bun `S3Client`)
- **Redis + BullMQ** - Transcode job queue
- **hls.js** - HLS playback in the browser

## Lokales Video-Streaming (MVP)

Eigenes Hosten von Filmen/Videos mit Upload, DB-Metadaten und Browser-Streaming. Übersicht: [STREAMING_MVP.md](./STREAMING_MVP.md), ausführlich: [doc/mvp-streaming.md](./doc/mvp-streaming.md).

## Getting Started

First, install the dependencies:

```bash
pnpm install
```

## Database Setup

This project uses PostgreSQL with Prisma.

1. Make sure you have a PostgreSQL database set up.
2. Update your `apps/server/.env` file with your PostgreSQL connection details.

3. Apply the schema to your database:

```bash
pnpm run db:push
```

Then, run the development server:

```bash
pnpm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser to see the web application.
Use the Expo Go app to run the mobile application.
The API is running at [http://localhost:3000](http://localhost:3000).

## Git Hooks and Formatting

- Format and lint fix: `pnpm run check`

## Project Structure

```
nook/
├── apps/
│   ├── web/         # Frontend application (React + Vite SPA)
│   ├── native/      # Mobile application (React Native, Expo)
│   └── server/      # Backend API (Hono)
├── packages/
│   ├── auth/        # Better Auth configuration
│   ├── config/      # Shared TypeScript config
│   ├── db/          # Prisma schema & client
│   ├── env/         # Validated environment (T3)
│   ├── storage/     # Bun S3 client for RustFS
│   ├── transcode-worker/  # BullMQ + FFmpeg worker
│   └── types/       # Shared DTOs
```

## Available Scripts

- `pnpm run dev`: Start all applications in development mode
- `pnpm run build`: Build all applications
- `pnpm run dev:web`: Start only the web application
- `pnpm run dev:server`: Start only the server
- `pnpm run dev:worker`: Start only the transcode worker (needs Redis + ffmpeg)
- `pnpm run check-types`: Check TypeScript types across all apps
- `pnpm run dev:native`: Start the React Native/Expo development server
- `pnpm run db:push`: Push schema changes to database
- `pnpm run db:studio`: Open database studio UI
- `pnpm run check`: Run Biome formatting and linting
- `cd apps/web && pnpm run desktop:dev`: Start Tauri desktop app in development
- `cd apps/web && pnpm run desktop:build`: Build Tauri desktop app
