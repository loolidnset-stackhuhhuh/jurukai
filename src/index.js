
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

// ==========================================
// JURUKAI PRESENCE SETTINGS
// ==========================================

const PRESENCE_SETTINGS = {
    // online, idle, dnd, or invisible
    status: 'online',

    // Keep false to have no activity displayed
    activitiesEnabled: ActivityType.Watching, name: 'jurukai.com',

    // Add activities here when you want them enabled
    // Types: Playing, Watching, Listening, Competing
    activities: [
        // { type: ActivityType.Playing, name: 'with commands' },
        // { type: ActivityType.Watching, name: 'over the server' },
        // { type: ActivityType.Listening, name: 'your requests' },
        // { type: ActivityType.Competing, name: 'for the top spot' }
    ],

    // Rotate through activities when more than one is added
    rotationIntervalSeconds: 15,

    // Optional custom status text
    // Leave as null to disable
    customStatus: discord.gg/jurukai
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

        await loadCommands(client);
        await loadEvents(client);

        await client.login(token);
    } catch (error) {
        console.error('[ALTARE] Startup failed:', error);
        process.exit(1);
    }
}

startBot();
