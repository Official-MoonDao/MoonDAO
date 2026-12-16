# gm-bot

Replaces the third-party GM Bot in MoonDAO's #gm channel.

- Reacts 🌞 to every message in #gm that starts with "gm" or "good morning".
- Counts one gm per member per UTC day. Saying gm on consecutive UTC days builds a streak; missing a whole UTC day resets it to 1 on the next gm.
- Stores streaks in the same Upstash Redis as `ui/` (keys `gm:user:<id>`, `gm:streaks`).
- `/gm-streak [member]` and `/gm-leaderboard` are served by the website's existing interactions endpoint (`ui/lib/discord/gmStreak.ts`), so this process only has to listen for messages.

It uses the existing MoonDAO Discord application, so there is no new bot to invite.

## One-time Discord setup

1. Discord developer portal → the MoonDAO application → **Bot** → enable **Message Content Intent**.
2. In #gm → Edit Channel → Permissions, make sure the MoonDAO bot can View Channel, Read Message History and Add Reactions.
3. Register the slash commands from `ui/`: `yarn discord:register` (needs `DISCORD_APPLICATION_ID`, `DISCORD_GUILD_ID`, `DISCORD_BOT_TOKEN`).
4. Remove the old GM Bot from the server so members don't get two reactions.

## Environment

| Variable | Value |
| --- | --- |
| `DISCORD_BOT_TOKEN` | Same token as `ui/` |
| `GM_CHANNEL_ID` | #gm channel ID (right-click the channel → Copy Channel ID) |
| `UPSTASH_REDIS_URL` | Same as `ui/` |
| `UPSTASH_REDIS_TOKEN` | Same as `ui/` |
| `GM_REACTION` | Optional, defaults to 🌞 |

Run exactly one instance. Two instances would both react to every gm.

## Local

```bash
yarn install
cp .env.example .env   # fill in values
yarn dev
yarn test
```

## Deploy (Google Cloud always-free e2-micro)

The bot holds a live gateway connection to Discord, so it needs an always-on machine rather than Cloud Run or Vercel. One e2-micro VM in `us-central1`, `us-west1` or `us-east1` with a standard persistent disk is covered by the Google Cloud free tier. Check the billing page after the first month; Google may charge a few cents a day for the VM's external IPv4 address.

```bash
gcloud compute instances create moondao-gm-bot \
  --zone=us-central1-a --machine-type=e2-micro \
  --image-family=debian-12 --image-project=debian-cloud \
  --boot-disk-size=30GB --boot-disk-type=pd-standard

gcloud compute ssh moondao-gm-bot --zone=us-central1-a
```

On the VM:

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs git
sudo npm install -g yarn
git clone https://github.com/Official-MoonDao/MoonDAO.git
cd MoonDAO/gm-bot && yarn install --frozen-lockfile && yarn build
nano .env   # fill in the variables above

sudo tee /etc/systemd/system/gm-bot.service >/dev/null <<EOF
[Unit]
Description=MoonDAO gm bot
After=network-online.target

[Service]
WorkingDirectory=$PWD
ExecStart=/usr/bin/node dist/bot.js
Restart=always
RestartSec=5
User=$USER

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload && sudo systemctl enable --now gm-bot
journalctl -u gm-bot -f   # expect "gm bot online as ..."
```

To update: `git pull && yarn install --frozen-lockfile && yarn build && sudo systemctl restart gm-bot`.
