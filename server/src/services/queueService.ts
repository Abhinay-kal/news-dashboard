import logger from "../utils/logger";
import { runScrapingJob } from "../worker";

let isScraping = false;
let currentMessage = "";
let failedCount = 0;

/**
 * Starts an in-process keyword RSS scraping job if one isn't already running.
 */
export async function triggerScrapeJob(): Promise<boolean> {
	if (isScraping) {
		logger.warn("Scrape job is already active. Skipping.");
		return false;
	}

	isScraping = true;
	currentMessage = "Starting...";

	void runScrapingJob((message) => {
		currentMessage = message;
	})
		.catch((err) => {
			failedCount++;
			logger.error({ err }, "[Worker] Scraping job failed");
		})
		.finally(() => {
			isScraping = false;
			currentMessage = "";
		});

	logger.info("In-process scrape job started.");
	return true;
}

/**
 * Returns the current status of the in-process scraping job.
 */
export async function getScrapingStatus() {
	return {
		isScraping,
		waiting: 0,
		failed: failedCount,
		message: currentMessage,
	};
}
