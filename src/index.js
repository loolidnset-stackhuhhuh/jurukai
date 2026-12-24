
import 'dotenv/config';
import { createServer } from 'node:http';
import { lookup } from 'node:dns/promises';
import tls from 'node:tls';

import {
    Client,
    GatewayIntentBits,
    Events,
    ActivityType
} from 'discord.js';

import { loadCommands } from './handlers/commandHandler.js';
import { loadEvents } from './handlers/eventHandler.js';

import { initializeDatabase } from './database/connection.js';
import { initializeAntiNukeDatabase } from './database/antinuke.js';
import { initializeHardbanDatabase } from './database/hardban.js';
import { initializeTempBanDatabase } from './database/tempban.js';
import { initializeAutoRoleDatabase } from './database/autorole.js';
import { initializeGiveawayDatabase } from './database/giveaways.js';
import { initializeServerSetupDatabase } from './database/serverSetup.js';
import { initializeVoiceMasterDatabase } from './database/voicemaster.js';

import { startGiveawayScheduler } from './services/giveawayService.js';

// ==========================================
// PRESENCE SETTINGS
// ==========================================

const PRESENCE_SETTINGS = {
    status: 'online',
    activitiesEnabled: true,
    activities: [
        { type: ActivityType.Playing, name: 'with commands' },
        { type: ActivityType.Watching, name: 'over the server' },
        { type: ActivityType.Listening, name: 'your requests' },
        { type: ActivityType.Competing, name: 'for the top spot' }
    ],
    rotationIntervalSeconds: 15,
    customStatus: '.gg/jurukai'
};

// ==========================================
// BOT SETUP
// ==========================================

const token = process.env.DISCORD_TOKEN;

if (!token) {
    console.error('[ALTARE] DISCORD_TOKEN is missing.');
    process.exit(1);
}

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildModeration,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMessageReactions,
        GatewayIntentBits.GuildVoiceStates
    ]
});

// ==========================================
// NETWORK TEST
// ==========================================

async function testDiscordConnection() {
    const host = 'gateway.discord.gg';

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('[NETWORK TEST] Testing Discord connectivity...');
    console.log(`[NETWORK TEST] Target: ${host}:443`);

    try {
        const addresses = await Promise.race([
            lookup(host, { all: true }),
            new Promise((_, reject) =>
                setTimeout(
                    () => reject(new Error('DNS lookup timed out')),
                    10000
                )
            )
        ]);

        console.log('[NETWORK TEST] DNS SUCCESS:', addresses);

    } catch (error) {
        console.error('[NETWORK TEST] DNS FAILED:', error.message);
        return;
    }

    try {
        await new Promise((resolve, reject) => {
            const socket = tls.connect({
                host,
                port: 443,
                servername: host,
                rejectUnauthorized: true
            });

            const timeout = setTimeout(() => {
                socket.destroy();
                reject(new Error('TLS connection timed out'));
            }, 10000);

            socket.once('secureConnect', () => {
                clearTimeout(timeout);
                console.log('[NETWORK TEST] TLS SUCCESS');
                socket.end();
                resolve();
            });

            socket.once('error', error => {
                clearTimeout(timeout);
                reject(error);
            });
        });

    } catch (error) {
        console.error('[NETWORK TEST] TLS FAILED:', error.message);
    }

    console.log('[NETWORK TEST] Diagnostic finished.');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
}

// ==========================================
// DISCORD AUTHENTICATION TEST
// ==========================================

async function testDiscordAuthentication() {
    console.log('[AUTH TEST] Checking Discord bot authentication...');

    try {
        const response = await fetch(
            'https://discord.com/api/v10/gateway/bot',
            {
                method: 'GET',
                headers: {
                    Authorization: `Bot ${token}`,
                    Accept: 'application/json'
                },
                signal: AbortSignal.timeout(15000)
            }
        );

        console.log(`[AUTH TEST] HTTP STATUS: ${response.status}`);

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));

            console.error(
                '[AUTH TEST] Discord rejected the request:',
                errorData.message || 'No error message provided'
            );

            return false;
        }

        const data = await response.json();

        console.log('[AUTH TEST] AUTHENTICATION SUCCESS');
        console.log('[AUTH TEST] Gateway URL:', data.url);
        console.log('[AUTH TEST] Recommended shards:', data.shards);

        return true;

    } catch (error) {
        console.error('[AUTH TEST] REQUEST FAILED:', error.message);
        return false;
    }
}

// ==========================================
// DISCORD CONNECTION DIAGNOSTICS
// ==========================================

client.on('shardConnecting', id => {
    console.log(`[DISCORD] Shard ${id} is connecting...`);
});

client.on('shardReady', id => {
    console.log(`[DISCORD] Shard ${id} successfully connected.`);
});

client.on('shardDisconnect', (event, id) => {
    console.error(
        `[DISCORD] Shard ${id} disconnected:`,
        event?.code,
        event?.reason
    );
});

client.on('shardReconnecting', id => {
    console.warn(`[DISCORD] Shard ${id} is reconnecting...`);
});

client.on('shardError', (error, id) => {
    console.error(`[DISCORD] Shard ${id} connection error:`, error);
});

client.on('shardResume', (id, replayedEvents) => {
    console.log(
        `[DISCORD] Shard ${id} resumed. Replayed events: ${replayedEvents}`
    );
});

client.on('warn', warning => {
    console.warn('[DISCORD] Warning:', warning);
});

client.on('debug', message => {
    if (/gateway|websocket|heartbeat|identify|hello|ready|close|resume|reconnect/i.test(message)) {
        console.log('[DISCORD DEBUG]', message);
    }
});

// ==========================================
// STATUS API
// ==========================================

const HTTP_PORT = Number(process.env.PORT || 25513);

const statusServer = createServer((request, response) => {
    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (request.method === 'OPTIONS') {
        response.writeHead(204);
        response.end();
        return;
    }

    if (
        request.method !== 'GET' ||
        !['/api/status', '/health'].includes(request.url)
    ) {
        response.writeHead(404, {
            'Content-Type': 'application/json'
        });

        response.end(JSON.stringify({ error: 'Not found' }));
        return;
    }

    const ready = client.isReady();

    response.writeHead(200, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store'
    });

    response.end(JSON.stringify({
        service: 'Jurukai',
        status: ready ? 'online' : 'offline',
        bot_ready: ready,
        uptime_seconds: Math.floor(process.uptime()),
        guilds: ready ? client.guilds.cache.size : 0,
        latency_ms: ready ? Math.round(client.ws.ping) : null,
        checked_at: new Date().toISOString()
    }));
});

statusServer.listen(HTTP_PORT, '0.0.0.0', () => {
    console.log(`[JURUKAI STATUS] API listening on port ${HTTP_PORT}`);
});

// ==========================================
// PRESENCE HANDLER
// ==========================================

let activityIndex = 0;
let activityRotation;

function updatePresence() {
    if (!client.user) return;

    const activities = [];

    if (PRESENCE_SETTINGS.customStatus) {
        activities.push({
            name: 'Custom Status',
            type: ActivityType.Custom,
            state: PRESENCE_SETTINGS.customStatus
        });
    }

    if (
        PRESENCE_SETTINGS.activitiesEnabled &&
        PRESENCE_SETTINGS.activities.length > 0
    ) {
        activities.push(
            PRESENCE_SETTINGS.activities[
                activityIndex % PRESENCE_SETTINGS.activities.length
            ]
        );
    }

    client.user.setPresence({
        status: PRESENCE_SETTINGS.status,
        activities
    });
}

function startActivityRotation() {
    if (activityRotation) clearInterval(activityRotation);

    if (
        !PRESENCE_SETTINGS.activitiesEnabled ||
        PRESENCE_SETTINGS.activities.length <= 1
    ) return;

    activityRotation = setInterval(() => {
        activityIndex =
            (activityIndex + 1) %
            PRESENCE_SETTINGS.activities.length;

        updatePresence();
    }, PRESENCE_SETTINGS.rotationIntervalSeconds * 1000);
}

client.once(Events.ClientReady, readyClient => {
    console.log('[DISCORD] ClientReady event received.');

    updatePresence();
    startActivityRotation();
    startGiveawayScheduler(client);

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('ALTARE IS ONLINE');
    console.log(`Account: ${readyClient.user.tag}`);
    console.log(`Servers: ${readyClient.guilds.cache.size}`);
    console.log(`Availability: ${PRESENCE_SETTINGS.status}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
});

// ==========================================
// ERROR HANDLING
// ==========================================

client.on(Events.Error, error => {
    console.error('[ALTARE] Discord error:', error);
});

process.on('unhandledRejection', error => {
    console.error('[ALTARE] Unhandled rejection:', error);
});

process.on('uncaughtException', error => {
    console.error('[ALTARE] Uncaught exception:', error);
});

// ==========================================
// START BOT
// ==========================================

async function startBot() {
    try {
        console.log('[ALTARE] Starting...');

        await initializeDatabase();
        await initializeAntiNukeDatabase();
        await initializeHardbanDatabase();
        await initializeTempBanDatabase();
        await initializeAutoRoleDatabase();
        await initializeGiveawayDatabase();
        await initializeServerSetupDatabase();
        await initializeVoiceMasterDatabase();

        console.log('[ALTARE] All databases initialized.');

        await loadCommands(client);
        await loadEvents(client);

        console.log('[ALTARE] Commands and events loaded.');

        await testDiscordConnection();

        const authenticated = await testDiscordAuthentication();

        if (!authenticated) {
            console.error(
                '[ALTARE] Authentication test failed. Discord login will not be attempted.'
            );
            return;
        }

        console.log('[ALTARE] Attempting Discord login...');

        await client.login(token);

        console.log('[ALTARE] Discord login promise resolved.');

    } catch (error) {
        console.error('[ALTARE] Startup failed:', error);
        process.exit(1);
    }
}

startBot();
