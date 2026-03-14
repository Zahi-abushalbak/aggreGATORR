import { setUser, readConfig  } from "./config.js";
import * as queries from "./lib/db/queries/users.js";
import { fetchFeed } from "./lib/rss.js";
import { createFeed, getFeeds, getFeedByUrl, createFeedFollow, getFeedFollowsForUser, deleteFeedFollow } from "./lib/db/queries/feeds.js";
import type { Feed, User } from "./lib/db/schema.js";
import { scrapeFeeds } from "./lib/scraper.js";
import { getPostsForUser } from "./lib/db/queries/posts.js";

type CommandHandler = (cmdName: string, ...args: string[]) => Promise<void>;
type CommandsRegistry = Record<string, CommandHandler>;
type UserCommandHandler = (
  cmdName: string,
  user: User,
  ...args: string[]
) => Promise<void>;

function middlewareLoggedIn(handler: UserCommandHandler): CommandHandler {
  return async (cmdName: string, ...args: string[]): Promise<void> => {
    const config = readConfig();
    if (!config.currentUserName) {
      throw new Error("No user logged in");
    }
    const user = await queries.getUserByName(config.currentUserName);
    if (!user) {
      throw new Error(`User ${config.currentUserName} does not exist`);
    }
    await handler(cmdName, user, ...args);
  };
}

async function handlerLogin(cmdName: string, ...args: string[]): Promise<void> {
  if (args.length === 0) {
    throw new Error("login requires a username argument");
  }
  const user = await queries.getUserByName(args[0]);
  if (!user) {
    throw new Error(`User ${args[0]} does not exist`);
  }
  setUser(args[0]);
  console.log(`User set to: ${args[0]}`);
}

async function handlerRegister(cmdName: string, ...args: string[]): Promise<void> {
  if (args.length === 0) {
    throw new Error("register requires a username argument");
  }
  const user = await queries.createUser(args[0]);
  setUser(args[0]);
  console.log(`User created: ${args[0]}`);
  console.log(user);
}

async function handlerUsers(cmdName: string, ...args: string[]): Promise<void> {
  const users = await queries.getUsers();
  const config = readConfig();
  for (const user of users) {
    if (user.name === config.currentUserName) {
      console.log(`* ${user.name} (current)`);
    } else {
      console.log(`* ${user.name}`);
    }
  }
}

async function handlerReset(cmdName: string, ...args: string[]): Promise<void> {
  await queries.deleteAllUsers();
  console.log("All users deleted successfully");
}

async function handlerAgg(cmdName: string, ...args: string[]): Promise<void> {
  if (args.length === 0) {
    throw new Error("agg requires a time_between_reqs argument");
  }
  const timeBetweenRequests = parseDuration(args[0]);
  console.log(`Collecting feeds every ${args[0]}`);

  scrapeFeeds().catch(console.error);

  const interval = setInterval(() => {
    scrapeFeeds().catch(console.error);
  }, timeBetweenRequests);

  await new Promise<void>((resolve) => {
    process.on("SIGINT", () => {
      console.log("Shutting down feed aggregator...");
      clearInterval(interval);
      resolve();
    });
  });
}

async function handlerFeeds(cmdName: string, ...args: string[]): Promise<void> {
  const allFeeds = await getFeeds();
  for (const feed of allFeeds) {
    console.log(`Name: ${feed.name}`);
    console.log(`URL: ${feed.url}`);
    console.log(`User: ${feed.userName}`);
  }
}

async function handlerAddFeed(cmdName: string, user: User, ...args: string[]): Promise<void> {
  if (args.length < 2) {
    throw new Error("addfeed requires a name and url argument");
  }
  const feed = await createFeed(args[0], args[1], user.id);
  const feedFollow = await createFeedFollow(user.id, feed.id);
  printFeed(feed, user);
  console.log(`Following: ${feedFollow.feedName}`);
}

async function handlerFollow(cmdName: string, user: User, ...args: string[]): Promise<void> {
  if (args.length === 0) {
    throw new Error("follow requires a url argument");
  }
  const feed = await getFeedByUrl(args[0]);
  if (!feed) {
    throw new Error(`Feed ${args[0]} does not exist`);
  }
  const feedFollow = await createFeedFollow(user.id, feed.id);
  console.log(`Following: ${feedFollow.feedName}`);
  console.log(`User: ${feedFollow.userName}`);
}

async function handlerFollowing(cmdName: string, user: User, ...args: string[]): Promise<void> {
  const followedFeeds = await getFeedFollowsForUser(user.id);
  for (const follow of followedFeeds) {
    console.log(`* ${follow.feedName}`);
  }
}

async function handlerUnfollow(cmdName: string, user: User, ...args: string[]): Promise<void> {
  if (args.length === 0) {
    throw new Error("unfollow requires a url argument");
  }
  await deleteFeedFollow(user.id, args[0]);
  console.log(`Unfollowed: ${args[0]}`);
}

async function handlerBrowse(cmdName: string, user: User, ...args: string[]): Promise<void> {
  const limit = args.length > 0 ? parseInt(args[0]) : 2;
  const userPosts = await getPostsForUser(user.id, limit);
  for (const post of userPosts) {
    console.log(`Title: ${post.title}`);
    console.log(`URL: ${post.url}`);
    console.log(`Published: ${post.publishedAt}`);
    console.log(`Description: ${post.description}`);
    console.log("---");
  }
}

function registerCommand(registry: CommandsRegistry, cmdName: string, handler: CommandHandler): void {
  registry[cmdName] = handler;
}

async function runCommand(registry: CommandsRegistry, cmdName: string, ...args: string[]): Promise<void> {
  const handler = registry[cmdName];
  if (!handler) {
    throw new Error(`unknown command: ${cmdName}`);
  }
  await handler(cmdName, ...args);
}



function printFeed(feed: Feed, user: User): void {
  console.log(`Feed: ${feed.name}`);
  console.log(`URL: ${feed.url}`);
  console.log(`User: ${user.name}`);
  console.log(`Created at: ${feed.createdAt}`);
  console.log(`Updated at: ${feed.updatedAt}`);
}

function parseDuration(durationStr: string): number {
  const regex = /^(\d+)(ms|s|m|h)$/;
  const match = durationStr.match(regex);
  if (!match) {
    throw new Error(`Invalid duration: ${durationStr}`);
  }
  const value = parseInt(match[1]);
  const unit = match[2];
  switch (unit) {
    case "ms": return value;
    case "s": return value * 1000;
    case "m": return value * 60 * 1000;
    case "h": return value * 60 * 60 * 1000;
    default: throw new Error(`Invalid duration unit: ${unit}`);
  }
}

async function main(): Promise<void> {
  const registry: CommandsRegistry = {};
  registerCommand(registry, "login", handlerLogin);
  registerCommand(registry, "register", handlerRegister);
  registerCommand(registry, "reset", handlerReset);
  registerCommand(registry, "users", handlerUsers);
  registerCommand(registry, "agg", handlerAgg);
  registerCommand(registry, "feeds", handlerFeeds);
  registerCommand(registry, "addfeed", middlewareLoggedIn(handlerAddFeed));
  registerCommand(registry, "follow", middlewareLoggedIn(handlerFollow));
  registerCommand(registry, "following", middlewareLoggedIn(handlerFollowing));
  registerCommand(registry, "unfollow", middlewareLoggedIn(handlerUnfollow));
  registerCommand(registry, "browse", middlewareLoggedIn(handlerBrowse));
  
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error("Error: not enough arguments provided");
    process.exit(1);
  }

  const [cmdName, ...cmdArgs] = args;
  try {
    await runCommand(registry, cmdName, ...cmdArgs);
  } catch (err) {
    console.error(`Error: ${(err as Error).message}`);
    process.exit(1);
  }
  process.exit(0);
}



main();
