# Repository instructions

## Project overview

Fitness Tracker is a mobile-first web app for logging nutrition and strength training. Users maintain their own food and exercise dictionaries, log meals and workouts, and review their progress over time.

A React, TypeScript, and Vite frontend talks to a single FastAPI backend over REST. The backend is organized into nutrition and training modules. PostgreSQL stores application data, and Docker Compose runs the stack for local development and self-hosting.

## Git conventions

- Use Conventional Commits with the format `<type>: <description>`. Example: `feat: add a health endpoint`.
- Name branches `<type>/<kebab-case-description>`. Example: `feat/docker-foundation`.
- Never use `codex` anywhere in a branch name.
