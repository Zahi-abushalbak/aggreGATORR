import { getNextFeedToFetch, markFeedFetched } from "./db/queries/feeds.js";
import { createPost } from "./db/queries/posts.js";
import { fetchFeed } from "./rss.js";

export async function scrapeFeeds(): Promise<void> {
  const feed = await getNextFeedToFetch();
  if (!feed) {
    console.log("No feeds to fetch");
    return;
  }
  console.log(`Fetching feed: ${feed.name} (${feed.url})`);
  await markFeedFetched(feed.id);
  const rssFeed = await fetchFeed(feed.url);
  for (const item of rssFeed.items) {
    const publishedAt = item.pubDate ? new Date(item.pubDate) : undefined;
    const post = await createPost(
      item.title,
      item.link,
      feed.id,
      item.description,
      publishedAt
    );
    if (post) {
      console.log(`  Saved: ${item.title}`);
    } else {
      console.log(`  Skipped (duplicate): ${item.title}`);
    }
  }
}