# Hosting GameGuessr on a Raspberry Pi

## The short version

- **The Pi only serves static files.** HTML, JavaScript, fonts and four JSON files. There's no login, no database and no server code that visitors can talk to.
- **Your Twitch secret never leaves the Pi.** A weekly job uses it to fetch data from IGDB. It sits in `.env`, readable only by a dedicated user and outside the folder the web server shares.
- **Nothing is opened on your router.** A tunnel (Tailscale Funnel or Cloudflare Tunnel) makes an outgoing connection and carries visitors in through it. Your home IP address stays hidden.
- **The web server only listens on `127.0.0.1`,** so the tunnel is the only way in.

| Reachable from the internet | Not reachable |
| --- | --- |
| The built game (static files) through the tunnel | Your Twitch Client Secret |
| | SSH and everything else on the Pi |
| | Other devices on your home network |

The remaining risks are bugs in Caddy, the tunnel software or the OS. Automatic updates (step 8) cover those.

## You need

- A Raspberry Pi 4 or 5 with **Raspberry Pi OS Lite (64-bit)**. A Pi 3B+ or Zero 2 W works too, but `npm ci` and builds are slow.
- Node.js 22 or 24. Node 24 has no 32-bit ARM builds, which is why the 64-bit OS matters (on a 32-bit OS use Node 22).
- Your Twitch app's Client ID and Client Secret.
- For Tailscale Funnel: a free Tailscale account. For Cloudflare Tunnel: a domain on Cloudflare.

All commands below run on the Pi over SSH unless they say otherwise.

## 1. Prepare the Pi

```bash
sudo apt update && sudo apt full-upgrade -y
sudo apt install -y unattended-upgrades unzip curl
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -   # setup_22.x on a 32-bit OS
sudo apt install -y nodejs
node --version
```

## 2. Create an app user and copy the project

The game gets its own system user. It owns the code and the secret; the web server runs as a different user and can only read the built site.

```bash
sudo useradd --system --create-home --home-dir /opt/gameguessr --shell /usr/sbin/nologin gameguessr
sudo chmod 755 /opt/gameguessr
```

Copy the project over **without `node_modules`** (Windows packages don't work on the Pi). The zip has none. From PowerShell on your PC:

```powershell
scp gameguessr.zip <your-user>@<pi-name>.local:~
```

Then on the Pi:

```bash
sudo unzip ~/gameguessr.zip -d /opt/gameguessr/
sudo mv /opt/gameguessr/gameguessr /opt/gameguessr/app
sudo chown -R gameguessr:gameguessr /opt/gameguessr/app
```

Using git instead? `sudo -u gameguessr git clone <your-repo-url> /opt/gameguessr/app`. Keep the repo private or make sure `.env` stays out of it (it's in `.gitignore`).

## 3. Add your Twitch credentials

```bash
cd /opt/gameguessr/app
sudo -u gameguessr cp .env.example .env
sudo -u gameguessr nano .env        # fill in TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET
sudo chmod 600 .env
ls -l .env                          # -rw------- 1 gameguessr gameguessr
```

## 4. Build the site and fetch the data

```bash
cd /opt/gameguessr/app
sudo -u gameguessr -H npm ci
sudo -u gameguessr -H npm run dataset
sudo -u gameguessr -H npm run build
ls dist/data                        # characters.json  meta.json  pool.json  search.json
```

## 5. Serve it with Caddy, on localhost only

Install Caddy from its own repository so you get security updates. The current commands are on [caddyserver.com/docs/install](https://caddyserver.com/docs/install) under Debian, Ubuntu, Raspbian. At the time of writing:

```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```

Use the GameGuessr config and check it:

```bash
sudo cp /opt/gameguessr/app/deploy/Caddyfile /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
sudo systemctl reload caddy
curl -sI http://127.0.0.1:8080 | head -1     # HTTP/1.1 200 OK
sudo ss -tlnp | grep caddy                   # only 127.0.0.1:8080 and the admin port 127.0.0.1:2019
```

If `ss` shows anything on `0.0.0.0` or `*:80`, the old default config is still loaded. Check `/etc/caddy/Caddyfile`.

## 6. Put it on the internet through a tunnel

Pick one.

### Option A: Tailscale Funnel (free, no domain needed)

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up                    # log in with the link it prints
sudo tailscale funnel --bg 8080
```

The first time, `tailscale funnel` prints a link to approve Funnel for your tailnet. Approve it and run the command again. The game is then live at `https://<pi-name>.<tailnet>.ts.net` (`tailscale funnel status` shows the address). A new address can take up to 10 minutes to work.

`--bg` keeps Funnel running after reboots. To take the game offline: `sudo tailscale funnel --bg 8080 off`.

Funnel is in beta, listens only on ports 443, 8443 and 10000, and has bandwidth limits. That's plenty for you and your friends. Its relays don't decrypt the traffic.

### Option B: Cloudflare Tunnel (your own domain)

1. Add your domain to Cloudflare (the Free plan is enough) and switch its nameservers.
2. In the Cloudflare dashboard, open **Tunnels**, create a tunnel of type cloudflared, pick Debian and arm64, and run the install command it shows on the Pi. That installs `cloudflared` as a service with your tunnel's token.
3. Add a public hostname such as `game.example.com` with service type **HTTP** and URL **127.0.0.1:8080**.

Cloudflare's guide: [developers.cloudflare.com/tunnel/get-started](https://developers.cloudflare.com/tunnel/get-started/).

To try it before you have a domain, `cloudflared tunnel --url http://127.0.0.1:8080` gives you a temporary `trycloudflare.com` address. It changes every time and is for testing only.

## 7. Refresh the data every week

The timer runs Mondays around 04:15, while nobody's playing, so the daily puzzle doesn't change mid-day. Weekly also keeps pictures working: IGDB deletes replaced images after 30 days.

```bash
cd /opt/gameguessr/app
sudo cp deploy/gameguessr-refresh.service deploy/gameguessr-refresh.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now gameguessr-refresh.timer
sudo systemctl start gameguessr-refresh.service      # run once now to test it
journalctl -u gameguessr-refresh.service -n 30 --no-pager
systemctl list-timers gameguessr-refresh.timer
```

The job runs as `gameguessr` in a sandbox that can only write to `public/data` and `dist/data`.

## 8. Lock the Pi down

- [ ] **No port forwarding.** Open your router's admin page and remove any forwards to the Pi. The tunnel doesn't need them.
- [ ] **Automatic security updates.** `sudo dpkg-reconfigure -plow unattended-upgrades` and answer Yes.
- [ ] **SSH with keys only.** Once your key works, create `/etc/ssh/sshd_config.d/10-keys-only.conf` containing `PasswordAuthentication no`, then `sudo systemctl restart ssh`. Never forward SSH to the internet; use Tailscale if you want to reach the Pi from outside.
- [ ] **Firewall: block everything coming in except SSH from home.** The tunnels only make outgoing connections, so they keep working.

  ```bash
  sudo apt install -y ufw
  sudo ufw default deny incoming
  sudo ufw default allow outgoing
  sudo ufw allow from 192.168.1.0/24 to any port 22 proto tcp   # use your home network's range
  sudo ufw allow in on tailscale0                               # only if you use Tailscale
  sudo ufw enable
  ```

- [ ] **Caddy on localhost only.** `sudo ss -tlnp` shows nothing listening on `0.0.0.0:80` or `0.0.0.0:443`.
- [ ] **The secret is private.** `ls -l /opt/gameguessr/app/.env` shows `-rw-------` and owner `gameguessr`. If it ever leaks, open the Twitch developer console, click New Secret on your app and update `.env`.
- [ ] **Optional:** if your router has a guest or IoT network, put the Pi on it. Then even a compromised Pi can't see your other devices.

## Updating the game later

Easiest with git:

```bash
cd /opt/gameguessr/app
sudo -u gameguessr git pull
sudo -u gameguessr -H npm ci
sudo -u gameguessr -H npm run build
```

`npm run build` copies `public/data` (kept fresh by the weekly job) into `dist`, so the data survives rebuilds. If you copy files over instead of using git, don't overwrite `.env`.

## Troubleshooting

| Problem | What to check |
| --- | --- |
| The tunnel address shows an error or a blank page | On the Pi, `curl -I http://127.0.0.1:8080` should say 200. Check the tunnel points at `127.0.0.1:8080`. |
| The game says "No game data yet" | `ls /opt/gameguessr/app/dist/data`. If it's empty, run `sudo systemctl start gameguessr-refresh.service`. |
| The refresh job fails | `journalctl -u gameguessr-refresh.service`. "Twitch rejected the credentials" means `.env` is wrong. |
| The service fails with "No such file or directory" at start | A data folder is missing: `sudo -u gameguessr mkdir -p /opt/gameguessr/app/public/data /opt/gameguessr/app/dist/data`. |
| `npm ci` runs out of memory on a small Pi | Build on your PC (`npm run build`) and copy `dist/` to the Pi instead. The Pi then only needs Node for the weekly job. |
