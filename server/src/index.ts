import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import rateLimit from "express-rate-limit";
import fs from "fs";
import helmet from "helmet";
import mongoose from "mongoose";
import cron from "node-cron";
import path from "path";
import articleRoutes from "./routes/articleRoutes";
import healthRoutes from "./routes/healthRoutes";
import { getScrapingStatus, triggerScrapeJob } from "./services/queueService";
import logger from "./utils/logger";

dotenv.config();

const app = express();
app.set("trust proxy", 1);

const PORT = process.env.PORT || 5001;

app.use(
	helmet({
		crossOriginResourcePolicy: { policy: "cross-origin" },
		contentSecurityPolicy: false,
		hsts: false,
		crossOriginOpenerPolicy: false,
	}),
);

app.use(cors());
app.use(express.json());

// Rate limiting (scoped to /api only; exempt loopback IPs)
const LOOPBACK_IPS = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const limiter = rateLimit({
	windowMs: 15 * 60 * 1000,
	max: 1000,
	skip: (req) => LOOPBACK_IPS.has(req.ip || "") || LOOPBACK_IPS.has(req.socket?.remoteAddress || ""),
	message: { error: "Too many requests from this IP, please try again later." },
});
app.use("/api", limiter);

// Health endpoint for Render
app.get("/api/health", (_req, res) => {
	res.json({
		ok: true,
		dbReady: mongoose.connection.readyState === 1,
		timestamp: new Date().toISOString(),
	});
});

// Mount keyword-search & health routes
app.use("/api/articles", articleRoutes);
app.use("/api/health", healthRoutes);

app.get("/api/refresh/status", async (_req, res) => {
	const status = await getScrapingStatus();
	res.json(status);
});

app.post("/api/refresh", async (_req, res) => {
	const added = await triggerScrapeJob();
	if (!added) {
		return res.status(400).json({ message: "Scraping already in progress" });
	}
	res.json({ message: "Worker job started" });
});

// External cron trigger (for cron-job.org at 7:00 AM & 2:00 PM IST when Render sleeps)
const handleCronScrape = async (req: express.Request, res: express.Response) => {
	const expectedSecret = process.env.CRON_SECRET;
	if (expectedSecret) {
		const provided = (req.headers["x-cron-secret"] as string) || (req.query.secret as string);
		if (provided !== expectedSecret) {
			return res.status(401).json({ error: "Unauthorized cron trigger" });
		}
	}

	const added = await triggerScrapeJob();
	res.json({ started: added, message: added ? "Scheduled scrape started" : "Scraping already in progress" });
};

app.get("/api/cron/scrape", handleCronScrape);
app.post("/api/cron/scrape", handleCronScrape);

// Serve built React frontend in single-service production deployments
const clientDistDir = path.join(__dirname, "../../client/dist");
if (fs.existsSync(clientDistDir)) {
	app.use(express.static(clientDistDir));
	app.use((req, res, next) => {
		if ((req.method !== "GET" && req.method !== "HEAD") || req.path.startsWith("/api")) {
			return next();
		}
		res.sendFile(path.join(clientDistDir, "index.html"));
	});
}

// In-process cron fallback for 7:00 AM & 2:00 PM IST when instance is already awake
cron.schedule(
	"0 7,14 * * *",
	async () => {
		logger.info("[Cron] 7:00 AM / 2:00 PM IST reached. Triggering RSS keyword scrape...");
		await triggerScrapeJob();
	},
	{ timezone: "Asia/Kolkata" } as any,
);

if (!process.env.MONGO_URI) {
	logger.error("MONGO_URI is not defined in .env file");
	process.exit(1);
}

mongoose
	.connect(process.env.MONGO_URI)
	.then(() => {
		logger.info("Connected to MongoDB");
	})
	.catch((err) => logger.error({ error: err }, "MongoDB connection error:"));

app.listen(PORT, () => {
	logger.info(`Server running on port ${PORT}`);
});
