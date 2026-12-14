
import 'dotenv/config';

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

import { startGiveawayScheduler } from './services/giveawayService.js';

// ==========================================
// JURUKAI PRESENCE SETTINGS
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
        const selectedActivity =
            PRESENCE_SETTINGS.activities[
                activityIndex % PRESENCE_SETTINGS.activities.length
            ];

        activities.push(selectedActivity);
    }

    client.user.setPresence({
        status: PRESENCE_SETTINGS.status,
        activities
    });
}

function startActivityRotation() {
    if (activityRotation) {
        clearInterval(activityRotation);
    }

    if (
        !PRESENCE_SETTINGS.activitiesEnabled ||
        PRESENCE_SETTINGS.activities.length <= 1
    ) {
        return;
    }

    activityRotation = setInterval(() => {
        activityIndex =
            (activityIndex + 1) %
            PRESENCE_SETTINGS.activities.length;

        updatePresence();
    }, PRESENCE_SETTINGS.rotationIntervalSeconds * 1000);
}

client.once(Events.ClientReady, readyClient => {
    updatePresence();
    startActivityRotation();

    // Start automatic giveaway checks.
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

        await loadCommands(client);
        await loadEvents(client);

        await client.login(token);
    } catch (error) {
        console.error('[ALTARE] Startup failed:', error);
        process.exit(1);
    }
}

startBot();
