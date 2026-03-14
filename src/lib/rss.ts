import { XMLParser } from "fast-xml-parser";

type RSSItem = {
  title: string;
  link: string;
  description: string;
  pubDate: string;
};

type RSSFeed = {
  title: string;
  link: string;
  description: string;
  items: RSSItem[];
};

async function fetchXML(feedURL: string): Promise<string> {
  const response = await fetch(feedURL, {
    headers: { "User-Agent": "gator" },
  });
  return response.text();
}

function extractChannel(parsed: any) {
  const channel = parsed?.rss?.channel;
  if (!channel) throw new Error("Invalid RSS feed: missing channel");
  return channel;
}

function extractMetadata(channel: any) {
  const { title, link, description } = channel;
  if (!title || !link || !description) {
    throw new Error("Invalid RSS feed: missing metadata");
  }
  return { title, link, description };
}

function isValidItem(item: any): boolean {
  return !!(item.title && item.link && item.description && item.pubDate);
}

function toRSSItem(item: any): RSSItem {
  return {
    title: item.title,
    link: item.link,
    description: item.description,
    pubDate: item.pubDate,
  };
}

function getRawItems(channel: any): any[] {
  if (!channel.item) return [];
  return Array.isArray(channel.item) ? channel.item : [channel.item];
}

function extractItems(channel: any): RSSItem[] {
  return getRawItems(channel).filter(isValidItem).map(toRSSItem);
}

export async function fetchFeed(feedURL: string): Promise<RSSFeed> {
  const xml = await fetchXML(feedURL);
  const parser = new XMLParser();
  const parsed = parser.parse(xml);
  const channel = extractChannel(parsed);
  const { title, link, description } = extractMetadata(channel);
  const items = extractItems(channel);
  return { title, link, description, items };
}