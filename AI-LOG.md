## 2026-11-19 12:13 | Antigravity | Add 19 requested Olympiad exams and morning email digest integration
- Changed: server/config/feeds.json, server/src/services/filteringService.ts, server/src/services/alertService.ts, client/src/components/DailyView.tsx
- Why: Expand Olympiad monitoring to 19 requested exams (IMO, SOF, SMC, NMTC, PRMO, IOQM, IOQJS, NSEP, NSEC, NSEB, NSEJS, SZF, UCF, STSE, NTSE, ANCQ, KAMP, KVPY, NDA), unblock NDA from negative keywords, and add to morning digest.
- Verify: Ran `npm --prefix client run build` (PASS), verified server boot & BullMQ worker with 248 sources, and checked UI on port 5174.
- Undo: git revert HEAD
- Risks/unknown: Scraper workload increased to 248 sources per daily run.
- Git: branch feature/olympiad-monitoring, local only

## 2026-11-19 10:28 | Antigravity | Add 28 Olympiads and talent searches to search feeds and portals
- Changed: feeds.json, filteringService, directScraperService, siteDiffService, DailyView.tsx
- Why: Monitor 28 national/international Olympiads (SOF, HBCSE, Unified Council, SilverZone, Indian Talent, MOF).
- Verify: Ran `npm --prefix client run build` (PASS), verified server boot & pre-seed of 70 portals (PASS).
- Undo: git revert HEAD
- Risks/unknown: New search feeds increase BullMQ job item count by 31 queries during daily scrape.
- Git: branch feature/olympiad-monitoring, local only

## 2026-11-19 09:44 | Antigravity | Configure frontend client to run on port 5174
- Changed: client/vite.config.ts, ~/Library/Application Support/news-dashboard/start-dashboard.sh
- Why: Port 5173 was occupied by an understand-anything dashboard process; reconfigured News Dashboard frontend to port 5174.
- Verify: Ran curl -s -I http://localhost:5174 (HTTP 200 OK) and verified News Dashboard HTML on /news.
- Undo: Revert port to 5173 in client/vite.config.ts and start-dashboard.sh.
- Risks/unknown: Any saved bookmarks pointing directly to port 5173 should now point to port 5174.
- Git: branch bugfix/rate-limit-cors-polling, local only

## 2026-11-18 11:51 | Antigravity | Fix 429 rate-limit lockout, CORS middleware order, and duplicate frontend polling
- Changed: server/src/index.ts, client/src/components/DailyView.tsx
- Why: Localhost hit 1000 req/15m during scraping due to global rate limiter (including /screenshots) mounted before cors() plus 4 overlapping frontend polling loops.
- Verify: Ran `cd client && npm run build` (PASS), restarted launchd server, verified `GET /api/articles?runDate=2026-11-18` returns HTTP 200 with CORS headers (PASS).
- Undo: git revert e8e4cce
- Risks/unknown: Non-local clients remain capped at 1000 req/15m on /api; browser UI refresh not manually clicked in headless browser.
- Git: branch bugfix/rate-limit-cors-polling, commit e8e4cce (local only, awaiting approval to push to public remote)

## 2026-11-17 14:45 | Antigravity | Fix failing scraping jobs and embed BullMQ worker lifecycle
- Changed: server/src/worker.ts, server/src/index.ts
- Why: Scraping jobs failed because worker was never launched on restart, jobs stalled due to 30s lock limits, and SearXNG was blocked by Cloudflare anti-bot captcha.
- Verify: Ran POST /api/scrape-and-email and verified worker actively processes Google News feeds via GET /api/refresh/status.
- Undo: git revert cb60226
- Risks/unknown: None; SearXNG was fully broken and Google News search covers all keywords cleanly.
- Git: branch bugfix/scraping-worker-searxng, commit cb60226

## 2026-11-17 10:36 | Antigravity | Synchronize site diff monitor, NEET scraper engine, and UI components
- Changed: client UI components, server scrapers/diff service, monitors config, .gitignore, scripts
- Why: Allow pulling and running news dashboard seamlessly across devices without platform binary churn
- Verify: Ran gitleaks secret scan across all staged changes (0 leaks); build artifacts pruned
- Undo: git revert dd62bc8 62e6e65 2fe6d81
- Risks/unknown: Other device must run npm install in client and server to fetch local platform dependencies
- Git: branch feature/site-diff-monitor (commits 2fe6d81, 62e6e65, dd62bc8)
