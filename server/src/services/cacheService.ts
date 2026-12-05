import NodeCache from "node-cache";

const articleCache = new NodeCache({ stdTTL: 300, checkperiod: 60 });

export function getCachedArticles(runDate: string): unknown[] | undefined {
	return articleCache.get<unknown[]>(`articles_${runDate}`);
}

export function setCachedArticles(runDate: string, articles: unknown[]): void {
	articleCache.set(`articles_${runDate}`, articles);
}

export function invalidateArticleCache(runDate?: string): void {
	if (runDate) {
		articleCache.del(`articles_${runDate}`);
		return;
	}
	const keys = articleCache.keys().filter((key) => key.startsWith("articles_"));
	if (keys.length > 0) {
		articleCache.del(keys);
	}
}
