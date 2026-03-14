# aggreGATOR

A CLI RSS feed aggregator that runs locally 

## Requirements
Node.js 
PostgreSQL 16+

## how to use
 step 1
 put this command in your terminal "npm install" to instal the dependencies
 
step 2
Create a config file at `~/.gatorconfig.json`:
{
  "db_url": "postgres://postgres:postgres@localhost:5432/gator?sslmode=disable"
}

step 3
Run migrations:
put this command in your terminal "npx drizzle-kit migrate"


## Commands

- `npm run start register <username>` - Register a new user
- `npm run start login <username>` - Login as a user
- `npm run start addfeed <name> <url>` - Add a new RSS feed
- `npm run start follow <url>` - Follow a feed
- `npm run start agg <interval>` - Start the aggregator (e.g. `1m`)
- `npm run start browse [limit]` - Browse latest posts