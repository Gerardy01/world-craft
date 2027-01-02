# World Craft server

Express, TypeScript, Sequelize and PostgreSQL 17.

## Getting started

```bash
npm install
cp .env.example .env   # then fill in DB_PASSWORD and JWT_SECRET
npm run db:up          # starts PostgreSQL in Docker, on 127.0.0.1:5433
npm run db:migrate
npm run dev            # http://localhost:5002, check /api/health
```

If your user may not use Docker, run `sudo docker compose up -d --wait` instead of `npm run db:up`.
Without SMTP settings, login codes are printed in the server's console.

## API

Everything is under `/api/v1` and answers with `{ status, message, userMessage, data }`, where `userMessage` is an error code. Routes marked 🔒 need `Authorization: Bearer <access token>`.

| Route | Body | Returns |
|---|---|---|
| `POST /account` | `email`, `password` | `verificationToken` and `email`, and emails a code |
| `POST /login` | `identifier` (email or username), `password` | `verificationToken` and `email`, and emails a code |
| `POST /resend-otp` | `verificationToken` | |
| `POST /verify-otp` | `code` (number), `verificationToken` | `accessToken`, and sets the refresh cookie |
| `POST /forgot-password` | `email` | `resetToken`, and emails a code if there is such an account |
| `POST /reset-password` | `code` (number), `resetToken`, `newPassword` | like `/verify-otp`, and signs out all other devices |
| `POST /token` | (refresh cookie) | new `accessToken`, and replaces the refresh cookie |
| `POST /logout` | (refresh cookie) | |
| 🔒 `GET /account/me` | | the account |
| 🔒 `PATCH /account/username` | `username` | the account and a new `accessToken` |
| 🔒 `GET /friends` | | `friends`, with the `world` each is in or null, and the open requests in `received` and `sent` |
| 🔒 `POST /friends/request` | `username` | like `GET /friends`. Accepts instead if that player had already asked |
| 🔒 `POST /friends/accept` | `accountId` of the sender | like `GET /friends` |
| 🔒 `POST /friends/decline` | `accountId` of the sender | like `GET /friends`. The sender may ask again |
| 🔒 `POST /friends/remove` | `accountId` of the friend | like `GET /friends` |
| 🔒 `GET /mod` | | `powers` that the player's role gives, and their `inventory` and `gems`. All empty without a role |
| 🔒 `POST /mod/power` | `key`, `active` | all `powers` |
| 🔒 `POST /mod/name` | `alias`, or null for their own name | all `powers` |
| 🔒 `GET /mod/items` | in the address: `search`, `category`, `cursor` | a page of `items` that moderators can add, and the `nextCursor` to ask for the one after it, or null |
| 🔒 `POST /mod/item` | `itemId` | all items of the player |
| 🔒 `POST /mod/gems` | `amount` | how many `gems` the player has now |

Access tokens last 15 minutes. A refresh token lasts 7 days and is replaced on every use. An account has at most 5: another login signs out the device that refreshed longest ago.

A friend request that isn't answered expires after 3 days; until then the sender can't send another. A player can have at most 100 requests to answer. Players who are in a world hear about changes through `friendsChanged` on the live connection, and through `friendMoved` when a friend enters or leaves a world. A friend is online while in a world: that is known from the live connection, so there is no separate heartbeat.

## Live connection

Playing goes over [Socket.IO](https://socket.io) on the same port, at `/api/socket`, with the access token as `auth.token`. All messages are in [`src/game/protocol.ts`](src/game/protocol.ts). A player enters a world with `join`, which creates the world if there is none with that name.

Chat goes to everyone in the same world with `chat`, and isn't saved: each game keeps the last 200 messages it got, until it is closed. A message has at most 120 characters, and a player can send 5 at once and then 1 per second. Players who are invisible can't chat, as that would give them away.

With `status` a game tells that its player is typing a message or is in a menu, which the others see beside them.

The server decides every hit, placement, drop and pickup. It gets positions from the game and only checks that they aren't too fast or outside the world, so it would not notice someone walking through blocks.

A world belongs to whoever places a world lock in it, until they break that lock. Only they (`admin_id`) and those in `sub_admin_ids` can then hit and place blocks. The game calls those co-admins. Only the owner adds and removes them (`setCoAdmin`). The owner and co-admins can `pull` a player to them, `kill` them, or `ban` them for an hour, but never do anything to the owner. They can also lock blocks that have a `lock` in the block data, like the entrance (`lockBlock`). That turns them into their other form, which with `membersOnly` only they pass through; like all walking, that is up to the game. Only the owner can break the world lock, and use it to see who is a co-admin or banned (`getMembers`, `unban`). Bans are in `worlds.bans`, are checked in `join`, and go away along with the lock. The rules for building are in [`src/game/world/access.ts`](src/game/world/access.ts).

Players can hit any tile in reach. Another player there takes the hit instead of the wall behind them, and is shoved: the server decides who, and their own game moves them.

Items to equip, and what they do, are in [`src/game/items/equipmentData.ts`](src/game/items/equipmentData.ts).
### Roles

An account can have a role (`accounts.role_id`, null for normal players). A row in `roles` has the `permissions` it gives: keys of [`src/config/permissions.json`](src/config/permissions.json), which has their names, whether they are switched on and off (`toggle`), and a `bonus` to the player's stats while on. Its `color` is that of the player's name, which also gets an `@` in front. The game shows a MOD button with whatever the player's role allows, in a world and on the home screen (over HTTP there, see `/mod`), but the server checks every use. A new permission also needs its key in `Permission` in `protocol.ts`, on both sides.

To give someone a role:

```sql
UPDATE accounts SET role_id = (SELECT id FROM roles WHERE name = 'superadmin') WHERE LOWER(username) = LOWER('SomeName');
```

It counts from the next time they enter a world. What they switched on stays on from world to world, until the server stops. For the others an `invisible` player isn't in the world at all, and to their friends they are offline; they also don't pick up items, as those would be seen to vanish. With `changeName` a player goes by another name, which may be that of someone else, and without their role showing. That is only for show: accounts keep their username, and the lists of co-admins and bans, friends, and whose world it is go by that. So names don't say who someone is: use the player's number in the world (`PlayerPosition.id`). `clearWorld` empties the world the player is in, whoever owns it: all blocks, walls and dropped items, except what can't be broken and locks.

Worlds with players in them are kept in memory. Changes to worlds, items and gems are saved together every 5 seconds and when the server stops, so a crash loses at most the last few seconds. This also means that only one server can run on a database at a time.

## Layout

The live part of the server is in `src/realtime`, and the rules of the world in `src/game`. The game has its own copy of those rules: messages (`net/protocol.ts`), sizes, speeds and reach (`config.ts`), and the blocks, items and world in the folders of the same name. **Change both together**, or players see something else than what the server decides.

### Area locks

The small, medium and big lock make only a part of a world someone's own. Their `size` is in the block data: how many tiles wide the square is, and squared, the most tiles they can cover. Everything about them is in [`src/realtime/AreaLocks.ts`](src/realtime/AreaLocks.ts), which tiles they cover in [`src/game/world/lockArea.ts`](src/game/world/lockArea.ts), and they are saved in `worlds.area_locks`. Two locks never cover the same tile: the first one keeps it.

- **Who may build there:** who placed the lock, everyone they gave access (`changeAreaLock`), and the owner of the world. Not its co-admins, unless they were given access. Inside, those can do all that someone can in their own world, like locking an entrance.
- **The lock itself:** only who placed it can break it or change it, so not the owner of the world either. Moderators with `buildAnywhere` can break it.
- **Its shape:** a square at first. With `blocks` it is the lock and the blocks and walls connected to it, nearest first. That is how it is at that moment: after building more, the player has to ask for it again.
- **With a world lock:** in a world that is someone's own, only the owner can place area locks, not co-admins. Moderators with `buildAnywhere` can too. A world lock can't be placed while others have an area lock in the world.

The rest of the code only asks what a player may do at a tile (`TileAccess` in `world/access.ts`), and not because of which lock.

### Gems and the shop

Players pay with gems (`accounts.gems`) in the shop, which is in the menu of a world. What it sells is in [`src/game/shop/offers.ts`](src/game/shop/offers.ts), also on both sides: an item, how many at a time, and the price. Another offer only needs an entry there. The server takes the gems and gives the items in one go (`PlayerInventory.buy`), or neither. The shop also shows packs of gems (`GEM_PACKS` in the game), which can't be bought yet: there is no way to pay. Players get them by breaking blocks, and moderators with `addGems` can add some.

What comes out of a block is in its `gems` in the block data of the server: from `min` (1 by default) to `max`, and the `chance` that there are any (always by default). So `{ min: 2, max: 15 }` gives 2 to 15 every time. [`src/game/amount.ts`](src/game/amount.ts) rolls that, and small amounts come up more often (`rarity`). Every block has to say something here, with `null` for no gems. Gems lie in the world as pieces of 1, 10, 30, 50 or 100 (`GEM_SIZES`, whose looks are in the game). All gems in a tile are always the fewest pieces possible, so ten of 1 become one of 10: see [`DroppedGems.ts`](src/game/gems/DroppedGems.ts). They are saved in `worlds.dropped_gems`.

### Seeds and trees

What comes out of a broken block is up to the block itself (`Block.getYield`): by its `loot` in the block data of the server, sometimes itself, sometimes its seed, and else nothing. Its gems are apart from that.

A block with a `tree` in its data has a seed, on both sides. Planting it is placing a tree: a [`Tree`](src/game/blocks/Tree.ts) is a block that grows, so it takes the place of a block, also for the seed of a wall. Nobody can have a tree as an item: that is the seed, with the same id (the one of the block plus 10000). After `growTime` one hit harvests it, which gives some of the block, sometimes a seed, and gems like the block does. Before that it takes 10 hits and gives nothing. It can only be planted right above a block with a surface (`hasSurface`: solid, or a `platform`), and stays when that one breaks later. While its seed is selected, the grid of what a player can reach only marks where it can be planted. The game shows a player standing in front of it what it is and how long it still takes. Trees also grow while nobody is in the world: `worlds.plants` has when each was planted.

### Signs

A block with the `sign` behavior can be written on with the wrench, by everyone who may build where it is (`write`). The game shows the text to a player standing in front of it. Texts are in `worlds.signs`, have at most 120 characters, and are gone when the block breaks: see [`src/realtime/Signs.ts`](src/realtime/Signs.ts).

### New blocks and items

The rest of the code never asks which block or item it has, by name or id: it goes by what is in the data.

- **Like one that exists:** only an entry in `blocks/blockData.ts` or `items/equipmentData.ts`, on both sides, and its PNG. `BlockData` and `EquipmentData` explain every setting.
- **A new rule or event for a block:** a class in `blocks/behaviors.ts`, which the data names in `behaviors` and can give settings of its own. If the server has to know too, also in its `blocks/behaviors.ts`. Blocks combine any number of behaviors, so there is no class per block.
- **A new way for something on the back to move:** a function in `game/src/entities/backMotions.ts`, named in `motion`. A moving picture over the player only needs an `overlay`. What that shows when the player hits is its `hitEffect`: a new kind is a class in `hitEffects.ts` beside it.
- **The ground of new worlds:** `GROUND` in `src/constants/world.ts`.

`routes` → `controller` → `orchestration` (only for what needs several services) → `services` → `repositories` → `models`. The database schema is in `migrations`.
