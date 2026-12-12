
import { EmbedBuilder } from 'discord.js';

import {
    getDatabase
} from '../database/connection.js';

import {
    getGiveaway,
    getActiveGiveaways,
    finishGiveaway
} from '../database/giveaways.js';

const GIVEAWAY_COLOR = 0x5865F2;
const GIVEAWAY_EMOJI = '🎉';

let giveawayScheduler = null;
let schedulerRunning = false;

// ==========================================
// DURATION PARSER
// ==========================================

export function parseGiveawayDuration(input) {
    if (!input || typeof input !== 'string') return null;

    const value = input.toLowerCase().replace(/\s+/g, '');
    const pattern = /(\d+)(s|m|h|d|w)/g;

    let totalSeconds = 0;
    let matchedText = '';
    let match;

    while ((match = pattern.exec(value)) !== null) {
        matchedText += match[0];

        const amount = Number(match[1]);
        const unit = match[2];

        const multipliers = {
            s: 1,
            m: 60,
            h: 3600,
            d: 86400,
            w: 604800
        };

        totalSeconds += amount * multipliers[unit];
    }

    if (
        matchedText !== value ||
        totalSeconds < 10 ||
        totalSeconds > 2592000
    ) {
        return null;
    }

    return totalSeconds;
}

// ==========================================
// GIVEAWAY EMBEDS
// ==========================================

export function createGiveawayEmbed(giveaway) {
    const endTimestamp = Math.floor(
        new Date(giveaway.ends_at).getTime() / 1000
    );

    return new EmbedBuilder()
        .setColor(GIVEAWAY_COLOR)
        .setTitle('🎉 GIVEAWAY')
        .setDescription(
            `**Prize:** ${giveaway.prize}\n\n` +
            `React with ${GIVEAWAY_EMOJI} to enter!`
        )
        .addFields(
            {
                name: 'Winner(s)',
                value: String(giveaway.winner_count),
                inline: true
            },
            {
                name: 'Hosted by',
                value: `<@${giveaway.host_id}>`,
                inline: true
            },
            {
                name: 'Ends',
                value: `<t:${endTimestamp}:R>`,
                inline: true
            }
        )
        .setFooter({
            text: 'Jurukai Giveaways'
        })
        .setTimestamp();
}

export function createEndedGiveawayEmbed(giveaway, winners) {
    const winnerText = winners.length
        ? winners.map(id => `<@${id}>`).join(', ')
        : 'No valid entries.';

    return new EmbedBuilder()
        .setColor(GIVEAWAY_COLOR)
        .setTitle('🎉 GIVEAWAY ENDED')
        .setDescription(
            `**Prize:** ${giveaway.prize}\n\n` +
            `**Winner(s):** ${winnerText}`
        )
        .addFields(
            {
                name: 'Hosted by',
                value: `<@${giveaway.host_id}>`,
                inline: true
            },
            {
                name: 'Total winners',
                value: String(winners.length),
                inline: true
            }
        )
        .setFooter({
            text: 'Jurukai Giveaways'
        })
        .setTimestamp();
}

// ==========================================
// FETCH GIVEAWAY ENTRIES
// ==========================================

async function getGiveawayEntries(message) {
    const reaction = message.reactions.cache.find(
        item => item.emoji.name === GIVEAWAY_EMOJI
    );

    if (!reaction) return [];

    const entrants = new Map();
    let after;

    while (true) {
        const options = { limit: 100 };

        if (after) {
            options.after = after;
        }

        const users = await reaction.users.fetch(options);

        if (users.size === 0) break;

        for (const user of users.values()) {
            if (!user.bot) {
                entrants.set(user.id, user.id);
            }
        }

        if (users.size < 100) break;

        after = users.last().id;
    }

    return [...entrants.values()];
}

// ==========================================
// RANDOM WINNER SELECTION
// ==========================================

function selectWinners(entrants, winnerCount, excluded = []) {
    const excludedIds = new Set(excluded);

    const available = entrants.filter(
        id => !excludedIds.has(id)
    );

    const winners = [];

    while (
        available.length > 0 &&
        winners.length < winnerCount
    ) {
        const index = Math.floor(
            Math.random() * available.length
        );

        winners.push(available.splice(index, 1)[0]);
    }

    return winners;
}

// ==========================================
// FETCH GIVEAWAY MESSAGE
// ==========================================

async function fetchGiveawayMessage(client, giveaway) {
    const channel = await client.channels.fetch(
        giveaway.channel_id
    );

    if (!channel || !channel.isTextBased()) {
        throw new Error('Giveaway channel could not be found.');
    }

    const message = await channel.messages.fetch(
        giveaway.message_id
    );

    return { channel, message };
}

// ==========================================
// END GIVEAWAY
// ==========================================

export async function endGiveaway(client, giveaway) {
    if (!giveaway || giveaway.status !== 'active') {
        return null;
    }

    const { channel, message } = await fetchGiveawayMessage(
        client,
        giveaway
    );

    const entrants = await getGiveawayEntries(message);

    const winners = selectWinners(
        entrants,
        giveaway.winner_count
    );

    const finished = await finishGiveaway(
        giveaway.message_id,
        winners
    );

    if (!finished) return null;

    await message.edit({
        embeds: [
            createEndedGiveawayEmbed(giveaway, winners)
        ]
    });

    if (winners.length > 0) {
        await channel.send({
            content:
                `🎉 Congratulations ${winners.map(id => `<@${id}>`).join(', ')}! ` +
                `You won **${giveaway.prize}**!`
        });
    } else {
        await channel.send({
            content:
                `The giveaway for **${giveaway.prize}** has ended, ` +
                'but nobody entered.'
        });
    }

    return {
        giveaway: finished,
        winners
    };
}

// ==========================================
// REROLL GIVEAWAY
// ==========================================

export async function rerollGiveaway(client, giveaway) {
    if (!giveaway || giveaway.status !== 'ended') {
        return null;
    }

    const { channel, message } = await fetchGiveawayMessage(
        client,
        giveaway
    );

    const entrants = await getGiveawayEntries(message);

    const previousWinners = Array.isArray(giveaway.winners)
        ? giveaway.winners
        : [];

    const winners = selectWinners(
        entrants,
        giveaway.winner_count,
        previousWinners
    );

    if (winners.length === 0) {
        return {
            winners: [],
            message: 'There are no new eligible entrants to reroll.'
        };
    }

    const db = getDatabase();

    await db.query(
        `UPDATE giveaways
         SET winners = $2::jsonb
         WHERE message_id = $1`,
        [
            giveaway.message_id,
            JSON.stringify([...previousWinners, ...winners])
        ]
    );

    await message.edit({
        embeds: [
            createEndedGiveawayEmbed(
                giveaway,
                [...previousWinners, ...winners]
            )
        ]
    });

    await channel.send({
        content:
            `🎉 The giveaway for **${giveaway.prize}** has been rerolled! ` +
            `New winner(s): ${winners.map(id => `<@${id}>`).join(', ')}`
    });

    return { winners };
}

// ==========================================
// AUTOMATIC GIVEAWAY SCHEDULER
// ==========================================

export function startGiveawayScheduler(client) {
    if (schedulerRunning) return;

    schedulerRunning = true;

    async function checkGiveaways() {
        try {
            const giveaways = await getActiveGiveaways();
            const now = Date.now();

            for (const giveaway of giveaways) {
                const endTime = new Date(
                    giveaway.ends_at
                ).getTime();

                if (endTime > now) continue;

                try {
                    await endGiveaway(client, giveaway);
                } catch (error) {
                    console.error(
                        '[JURUMI] Giveaway ending failed:',
                        error
                    );
                }
            }
        } catch (error) {
            console.error(
                '[JURUMI] Giveaway scheduler error:',
                error
            );
        }
    }

    checkGiveaways();

    giveawayScheduler = setInterval(
        checkGiveaways,
        15000
    );

    console.log('[JURUMI] Giveaway scheduler started.');
}

// ==========================================
// LOOK UP GIVEAWAY
// ==========================================

export async function findGiveaway(messageId) {
    return getGiveaway(messageId);
}

export async function findLatestActiveGiveaway(guildId) {
    const giveaways = await getActiveGiveaways();

    return giveaways.find(
        giveaway => giveaway.guild_id === guildId
    ) ?? null;
}
