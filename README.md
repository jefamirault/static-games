# static-games

Small, single-page games that run entirely in the browser: no accounts, no tracking,
nothing to install. Each folder is one game, served at its own subdomain.

| Game | Folder |
|---|---|
| Tic-Tac-Toe | [`tic-tac-toe/`](tic-tac-toe/) |

Utilities live in the sibling repo, **static-utilities**, which has the same shape and
holds the server setup (`server/`, README § Hosting) that both repos deploy to.

## Run locally

```sh
python3 -m http.server 8000      # then open http://localhost:8000/tic-tac-toe/
node --test test/*.test.js       # unit tests
CHROME_BIN=/path/to/chrome node dev/browser-test.mjs   # browser click-throughs
```

No build step and no dependencies: plain HTML, CSS and JavaScript, Node 22+ for the tests.
To use the games on your own site, change `shared/site.js` (where "← All apps" points).

## Deploy

`cp .env.example .env`, fill it in, then `./deploy.sh --dry-run` and `./deploy.sh`. Each
game folder goes to `$REMOTE_PATH/<folder>/` and is served at
`https://<folder>.$APPS_DOMAIN/`. After a new game's first deploy, add its name to the
certificate (static-utilities README § Hosting).

## License

MIT (see LICENSE). Third-party data bundled with a game is credited on that game's page.
