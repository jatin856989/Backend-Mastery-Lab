# Backend Mastery Lab

An interactive, 3D, visual learning site for backend Java / Spring Boot interview preparation.

- 🪐 **3D universe home**: every planet is a topic (26 topics, 5 phases)
- 🔬 **73 interactive labs**: HashMap internals, generational GC, thread pools, race conditions, deadlocks, virtual threads, Spring IoC/AOP/bean lifecycle, MVC request flow, auto-configuration, JPA entity states, N+1, transaction propagation, JWT (real HMAC signing), OAuth2 + PKCE, SQL joins, window functions, a B+ tree builder, isolation levels, circuit breaker, Saga, outbox, Kafka partitions & consumer groups, caching, LRU, rate limiters, consistent hashing, load balancing, CAP, Quartz clustering, Docker layers, Kubernetes in 3D, CI/CD, tracing, percentiles, DSA animations, TCP/TLS/OSI, a **Git simulator with a live commit graph**, GitHub PR flow, a **GitHub Actions runner** and a command reference
- ❓ **328 interview questions** with simple explanations, filters, flashcards and progress tracking (saved in your browser)
- 🗺️ 16-week roadmap and global search

## Run locally

Requires Node.js 18+ (you have Node 24).

```bash
cd E:\study_material
npm install
npm run dev        # open http://localhost:5173
```

## Deploy to Vercel

**Option A — GitHub (recommended)**
1. Create a GitHub repo and push this folder:
   ```bash
   git init
   git add .
   git commit -m "feat: backend mastery lab"
   git branch -M main
   git remote add origin https://github.com/<you>/backend-mastery-lab.git
   git push -u origin main
   ```
2. On vercel.com → **Add New… → Project** → import the repo.
3. Vercel auto-detects **Vite**: build command `npm run build`, output directory `dist`. Click **Deploy**.

Every later `git push` to `main` redeploys automatically.

**Option B — Vercel CLI**
```bash
npm i -g vercel
vercel          # preview deployment
vercel --prod   # production
```

`vercel.json` already rewrites all routes to `index.html`, so deep links like `/topic/git/git-sim` work after a refresh.

## Project structure

```
src/
  App.jsx                 routes + top bar
  styles.css              design system (dark glass UI)
  data/topics.js          topic catalogue, micro-topics, lab list
  data/qa.json            interview Q&A (from the Excel guide)
  data/progress.js        localStorage progress store
  components/engine.jsx   reusable engines: stepper, sequence diagrams, pipelines, state machines
  three/                  3D scenes (Galaxy home, JVM, Kubernetes)
  viz/                    all interactive labs, grouped by area
  viz/registry.js         lab id → component (lazy-loaded)
  pages/                  Home, Topic, Roadmap, Search
```

### Add your own lab
1. Write a component in `src/viz/…` (reuse `SequenceViz`, `PipelineViz` or `StateMachineViz` from `engine.jsx` for quick ones).
2. Register it in `src/viz/registry.js`.
3. Add `['your-id', 'Title', 'subtitle']` to the topic's lab list in `src/data/topics.js`.
