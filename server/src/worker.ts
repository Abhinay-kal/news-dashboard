import dotenv from "dotenv";
import fs from "fs";
import mongoose from "mongoose";
import path from "path";
import Article from "./models/Article";
import { invalidateArticleCache } from "./services/cacheService";
import { determineCategory, trainCategorizer } from "./services/categorizationService";
import { findStoryCluster } from "./services/deduplicationService";
import { evaluateArticleRelevance, evaluateMainSiteRelevance, isArticleRecent } from "./services/filteringService";
import { extractThumbnailUrl } from "./services/imageExtractionService";
import { fetchRssFeed } from "./services/rssService";
import { calculateUrgencyScore } from "./services/sentimentService";
import { generateSummary } from "./services/summarizationService";
import logger from "./utils/logger";

dotenv.config();

interface FeedEntry {
	url: string;
	category: string;
	keyword: string;
}

function loadFeedEntries(): FeedEntry[] {
	const feedsConfigPath = path.join(__dirname, "../config/feeds.json");
	const feedsConfig = JSON.parse(fs.readFileSync(feedsConfigPath, "utf-8"));
	const feeds: FeedEntry[] = [];

	for (const category in feedsConfig) {
		// Skip Twitter handles — deployment uses Google News RSS keyword searching only
		if (category === "Twitter_Accounts") continue;

		const keywords: string[] = feedsConfig[category] || [];
		for (const keyword of keywords) {
			if (keyword.startsWith("http")) {
				feeds.push({ url: keyword, category, keyword });
			} else {
				const encoded = encodeURIComponent(keyword);
				feeds.push({
					url: `https://news.google.com/rss/search?q=${encoded}&hl=en-IN&gl=IN&ceid=IN:en`,
					category,
					keyword,
				});
			}
		}
	}

	return feeds;
}

const RSS_FEEDS = loadFeedEntries();

export async function runScrapingJob(onProgress?: (message: string) => void): Promise<number> {
	logger.info(`[Worker] Starting scraping job at ${new Date().toISOString()}`);
	logger.info(`[Worker] Loaded ${RSS_FEEDS.length} dynamic feed URLs from configuration.`);

	const allProcessedArticles: unknown[] = [];

	try {
		if (mongoose.connection.readyState !== 1) {
			await mongoose.connect(process.env.MONGO_URI as string);
			logger.info("[Worker] Connected to database.");
		}
		await trainCategorizer();

		const runDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
		const totalSources = RSS_FEEDS.length;
		let currentSource = 0;

		for (const feed of RSS_FEEDS) {
			currentSource++;
			onProgress?.(`${currentSource}/${totalSources} sources`);
			logger.info(`[Worker] Fetching articles from ${feed.url}...`);

			try {
				const rawArticles = await fetchRssFeed(feed.url);
				logger.info(`[Worker] Processing ${rawArticles.length} articles from ${feed.url}...`);

				for (const raw of rawArticles.slice(0, 10)) {
					logger.info(`Processing: ${raw.title}`);

					const relevance = await evaluateArticleRelevance(raw.title, raw.originalContent || "");
					if (!relevance.isRelevant) {
						logger.info(`  -> Filtered out: ${relevance.reason}`);
						continue;
					}

					const dateCheck = await isArticleRecent(raw.pubDate, raw.sourceUrl, 48);
					if (!dateCheck.isRecent) {
						logger.info(`  -> Rejected (Old News): ${dateCheck.reason}`);
						continue;
					}

					logger.info(`  -> Accepted: ${relevance.reason} and is Recent.`);
					const summary = await generateSummary(raw.originalContent || raw.title, !!raw.originalContent);

					let category = "General";
					if (feed.category === "Olympiads") {
						category = "Olympiads";
					} else if (
						feed.category === "Main_Site_News" ||
						relevance.reason.includes("P0 override keyword") ||
						evaluateMainSiteRelevance(raw.title, Array.isArray(summary) ? summary.join(" ") : (summary || ""))
					) {
						category = "Main_Site_News";
					} else {
						category = determineCategory(raw.title, summary);
					}

					const clusterResult = await findStoryCluster(raw.title, raw.originalContent || raw.title);
					const finalStoryId = clusterResult === "NEW" ? new mongoose.Types.ObjectId().toString() : clusterResult;

					const finalThumbnailUrl = await extractThumbnailUrl(raw.sourceUrl, raw.thumbnailUrl);
					const urgencyScore = calculateUrgencyScore(raw.title, summary);

					const articleData = {
						title: raw.title,
						sourceUrl: raw.sourceUrl,
						link: raw.sourceUrl,
						topicCategory: category,
						summary,
						status: "PENDING",
						runDate,
						thumbnailUrl: finalThumbnailUrl,
						storyId: finalStoryId,
						urgencyScore,
					};
					allProcessedArticles.push(articleData);

					await Article.findOneAndUpdate({ sourceUrl: articleData.sourceUrl }, articleData, { upsert: true });
					invalidateArticleCache(runDate);
				}
			} catch (feedError) {
				logger.error({ error: feedError }, `[Worker] Error processing feed ${feed.url}:`);
			}
		}

		logger.info(`[Worker] RSS Job completed. Saved ${allProcessedArticles.length} articles.`);
		return allProcessedArticles.length;
	} catch (error) {
		logger.error({ error }, "[Worker] Error during scraping job");
		throw error;
	} finally {
		logger.info("[Worker] Job completed.");
	}
}

if (require.main === module) {
	runScrapingJob((msg) => logger.info(`[Worker Progress] ${msg}`))
		.then(() => process.exit(0))
		.catch(() => process.exit(1));
}
