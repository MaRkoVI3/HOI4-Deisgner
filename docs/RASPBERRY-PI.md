# Running General Staff on a Raspberry Pi 5

Everything runs on the Pi: the website, the accounts and the saved designs.
The database is a single file, `data/general-staff.db`.

You need a Pi 5 with Raspberry Pi OS (64-bit, Bookworm or newer) and a
network connection. Run every command below in a terminal on the Pi, or over SSH.

## 1. Install Docker (one time)

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
```

Log out and back in (or reboot) so the `docker` group applies. Check it works:

```bash
docker run --rm hello-world
```

## 2. Get the code

```bash
cd ~
git clone -b pi-rebuild https://github.com/MaRkoVI3/HOI4-Deisgner.git general-staff
cd general-staff
```

(Once the `pi-rebuild` branch is merged into `main`, you can drop `-b pi-rebuild`.)

## 3. Configure

```bash
cp .env.example .env
mkdir -p data          # create it as your user, so the container can write to it
nano .env              # optional: change HOST_PORT, signups, Google sign-in
```

## 4. Start it

```bash
docker compose up -d --build
```

Open `http://<pi-address>:8080` from any device on your network. To find the
Pi's address, run `hostname -I`. On most home networks `http://raspberrypi.local:8080`
also works.

The container restarts by itself after a reboot or a crash.

Useful commands:

```bash
docker compose ps          # is it running and healthy?
docker compose logs -f     # live logs (Ctrl+C to stop watching)
docker compose restart
docker compose down        # stop it
```

## 5. Create your account, then close signups (optional)

1. Open the site, click **Sign in**, then **No account? Create one**.
2. If you don't want strangers making accounts, set `ALLOW_SIGNUPS=false` in
   `.env` and run `docker compose up -d`.

## Updating

```bash
cd ~/general-staff
git pull
docker compose up -d --build
```

### Or: use the image GitHub Actions builds

Every push to `main` or `pi-rebuild` runs the tests and publishes an image for
the Pi (arm64) and x86 to `ghcr.io/markovi3/hoi4-deisgner`, so the Pi doesn't
have to build anything. The repository is private, so log in once:

1. On GitHub: **Settings → Developer settings → Personal access tokens →
   Tokens (classic)**, create a token with only the `read:packages` scope.
2. On the Pi:

   ```bash
   echo <token> | docker login ghcr.io -u MaRkoVI3 --password-stdin
   echo PULL_POLICY=always >> ~/general-staff/.env
   ```

From then on an update is just:

```bash
cd ~/general-staff
docker compose up -d
```

`IMAGE_TAG` in `.env` picks the tag: `pi-rebuild` (the default), `main`, or a
release such as `2.1.0` (from a `v2.1.0` git tag).

## Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request: the tests on
Node 22 and 24, then a smoke test that builds the image, waits for the health
check, fetches the pages and game assets, and checks that cross-site writes are
refused. `.github/workflows/docker.yml` publishes the image. Dependabot keeps
the actions and the Node base image up to date.

Your data in `data/` is untouched by updates.

## Backups

Make a backup at any time, even while the site is running:

```bash
docker compose exec general-staff node scripts/backup.mjs
```

Backups land in `data/backups/` (the newest 14 are kept). To back up every
night at 3:00, run `crontab -e` and add:

```
0 3 * * * cd /home/<you>/general-staff && docker compose exec -T general-staff node scripts/backup.mjs >/dev/null 2>&1
```

Copy `data/backups/` to another machine or a USB stick now and then: a backup on
the same SD card does not survive a dead SD card.

To restore: stop the site (`docker compose down`), copy a backup over
`data/general-staff.db`, delete any `data/general-staff.db-wal` and
`data/general-staff.db-shm` files, then `docker compose up -d`.

## Reaching it from outside your home (and Google sign-in)

Inside your network, email-and-password accounts work without any extra setup.
To use the site from anywhere, or to turn on **Continue with Google**, the Pi needs
a public HTTPS address. The simplest option, with no ports opened on your router,
is a **Cloudflare Tunnel**. It needs a domain on a (free) Cloudflare account.

1. Install `cloudflared` on the Pi and create a tunnel. Follow Cloudflare's guide:
   <https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/get-started/create-remote-tunnel/>
2. Point a hostname (for example `hoi4.example.com`) at the service `http://localhost:8080`.
3. In `.env` set:
   ```
   PUBLIC_URL=https://hoi4.example.com
   TRUST_PROXY=1
   COOKIE_SECURE=true
   ```
4. `docker compose up -d`.

Tailscale is another option if you only want your own devices to reach it.

### Google sign-in

1. Go to <https://console.cloud.google.com/apis/credentials>, create a project if
   you need one, and set up the OAuth consent screen (type **External**, add your
   email as a test user while you try it).
2. **Create credentials → OAuth client ID → Web application.**
3. Under **Authorized redirect URIs** add `https://hoi4.example.com/api/auth/google/callback`
   (your `PUBLIC_URL` plus `/api/auth/google/callback`).
4. Put the client ID and secret in `.env`:
   ```
   GOOGLE_CLIENT_ID=....apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=....
   ```
5. `docker compose up -d`. The **Continue with Google** button shows up on the
   sign-in page. If someone already has an account with the same (verified)
   email, Google sign-in logs them into that account.

## Running without Docker

Node.js 22.13 or newer is the only requirement. There's nothing to `npm install`.

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
cd ~/general-staff
cp .env.example .env
npm start            # http://<pi-address>:3000
```

To keep it running after reboots without Docker, use a systemd service:

```ini
# /etc/systemd/system/general-staff.service
[Unit]
Description=General Staff HOI4 designer
After=network-online.target

[Service]
WorkingDirectory=/home/<you>/general-staff
ExecStart=/usr/bin/node --disable-warning=ExperimentalWarning server/index.js
Restart=always
User=<you>

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now general-staff
```

## Troubleshooting

- **"permission denied" on `data/` in the logs**: the folder was created by
  Docker as root. Run `sudo chown -R 1000:1000 data` and `docker compose restart`.
- **Page loads but sign-in says "Cross-site request blocked"**: you are behind a
  proxy or tunnel. Set `TRUST_PROXY=1` and `PUBLIC_URL`.
- **Google says `redirect_uri_mismatch`**: the redirect URI in Google Cloud must
  match `PUBLIC_URL` + `/api/auth/google/callback` exactly, including `https`.
- **Signed out after every restart over HTTP**: `COOKIE_SECURE=true` only works
  over HTTPS. Remove it if you use plain `http://` on your network.
