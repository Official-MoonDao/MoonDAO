import "dotenv/config";
import { Redis } from "@upstash/redis";
import { Client, Events, GatewayIntentBits } from "discord.js";
import { recordGm } from "./store";
import { isGm, utcDay } from "./streak";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`${name} is required`);
    process.exit(1);
  }
  return value;
}

const channelId = requireEnv("GM_CHANNEL_ID");
const reaction = process.env.GM_REACTION || "🌞";
const redis = new Redis({
  url: requireEnv("UPSTASH_REDIS_URL"),
  token: requireEnv("UPSTASH_REDIS_TOKEN"),
});

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    // Privileged: enable "Message Content Intent" in the Discord developer portal.
    GatewayIntentBits.MessageContent,
  ],
});

client.once(Events.ClientReady, (ready) => {
  console.log(`gm bot online as ${ready.user.tag}, watching ${channelId}`);
});

client.on(Events.MessageCreate, async (message) => {
  if (message.channelId !== channelId || message.author.bot) return;
  if (!isGm(message.content)) return;

  try {
    await message.react(reaction);
  } catch (err) {
    console.error("[gm] reaction failed", err);
  }

  try {
    const record = await recordGm(
      redis,
      message.author.id,
      utcDay(message.createdTimestamp)
    );
    if (record) {
      console.log(`[gm] ${message.author.id} streak ${record.streak}`);
    }
  } catch (err) {
    console.error("[gm] streak update failed", err);
  }
});

client.on(Events.Error, (err) => console.error("[gm] client error", err));

client.login(requireEnv("DISCORD_BOT_TOKEN"));
