
import {
    EmbedBuilder,
    PermissionFlagsBits
} from 'discord.js';

import { getDatabase } from '../../database/connection.js';

import {
    createGiveaway,
    deleteGiveaway,
    getActiveGiveaways
} from '../../database/giveaways.js';

import {
    findGiveaway,
    findLatestActiveGiveaway,
    endGiveaway,
    rerollGiveaway,
    parseGiveawayDuration,
    createGiveawayEmbed
} from '../../services/giveawayService.js';

const COLOR = 0x303030;
const EMOJI = '🎉';

function responseEmbed(description, color = COLOR) {
    return new EmbedBuilder()
        .setColor(color)
        .setDescription(description);
}

// ==========================================
// FIND TARGET GIVEAWAY
// ==========================================

async function getTargetGiveaway(guildId, messageId, status) {
    if (messageId) {
        const giveaway = await findGiveaway(messageId);

        if (!giveaway || giveaway.guild_id !== guildId) {
            return null;
        }

        if (status && giveaway.status !== status) {
            return null;
        }

        return giveaway;
    }

    if (status === 'active') {
        return findLatestActiveGiveaway(guildId);
    }

    const db = getDatabase();

    const result = await db.query(
        `SELECT *
         FROM giveaways
         WHERE guild_id = $1
         AND ($2::varchar IS NULL OR status = $2)
         ORDER BY created_at DESC
         LIMIT 1`,
        [guildId, status]
    );

    return result.rows[0] ?? null;
}

// ==========================================
// ACTIVE GIVEAWAY LIST
// ==========================================

async function sendGiveawayList(message) {
    const giveaways = await getActiveGiveaways();

    const guildGiveaways = giveaways.filter(
        giveaway => giveaway.guild_id === message.guild.id
    );

    const embed = new EmbedBuilder()
        .setColor(COLOR)
        .setAuthor({
            name: message.guild.name,
            iconURL: message.guild.iconURL({ size: 256 }) || undefined
        })
        .setTitle('Active Giveaways');

    if (guildGiveaways.length === 0) {
        embed.setDescription('There are currently no active giveaways.');
        
        return message.channel.send({
            embeds: [embed]
        });
    }

    const entries = guildGiveaways.slice(0, 20).map(giveaway => {
        const endTimestamp = Math.floor(
            new Date(giveaway.ends_at).getTime() / 1000
        );

        return (
            `**${giveaway.prize}**\n` +
            `\`${giveaway.message_id}\` · ends <t:${endTimestamp}:R>`
        );
    });

    embed.setDescription(entries.join('\n\n'));

    if (guildGiveaways.length > 20) {
        embed.setFooter({
            text: `Showing 20 of ${guildGiveaways.length} active giveaways.`
        });
    }

    return message.channel.send({
        embeds: [embed]
    });
}

// ==========================================
// COMMAND
// ==========================================

export default {
    name: 'giveaway',

    aliases: ['gaw', 'gw'],

    description: 'Create and manage reaction-based giveaways.',

    requiredPermission: PermissionFlagsBits.ManageGuild,

    async execute(client, message, args) {
        const subcommand = args[0]?.toLowerCase();

        try {
            // ======================================
            // HELP
            // ======================================

            if (!subcommand) {
                return message.channel.send({
                    embeds: [
                        responseEmbed(
                            '**Giveaway Commands**\n\n' +
                            '`,gw start <duration> <winners> <prize>`\n' +
                            '`,gw list`\n' +
                            '`,gw end [message ID]`\n' +
                            '`,gw reroll [message ID]`\n' +
                            '`,gw delete [message ID]`\n\n' +
                            '**Example:** `,gw start 1h 1 Nitro`\n\n' +
                            'Members enter by reacting with 🎉.'
                        )
                    ]
                });
            }

            // ======================================
            // LIST GIVEAWAYS
            // ======================================

            if (subcommand === 'list') {
                return sendGiveawayList(message);
            }

            // ======================================
            // START GIVEAWAY
            // ======================================

            if (subcommand === 'start') {
                const duration = parseGiveawayDuration(args[1]);
                const winnerCount = Number(args[2]);
                const prize = args.slice(3).join(' ').trim();

                if (
                    !duration ||
                    !Number.isInteger(winnerCount) ||
                    winnerCount < 1 ||
                    winnerCount > 20 ||
                    !prize
                ) {
                    return message.channel.send({
                        embeds: [
                            responseEmbed(
                                '**Invalid giveaway format.**\n\n' +
                                'Use: `,gw start <duration> <winners> <prize>`\n' +
                                'Example: `,gw start 1h 1 Nitro`\n\n' +
                                'Duration examples: `30s`, `10m`, `1h`, `2d`, `1w`.\n' +
                                'Duration must be between 10 seconds and 30 days.\n' +
                                'Winner count must be between 1 and 20.'
                            )
                        ]
                    });
                }

                const endsAt = new Date(
                    Date.now() + duration * 1000
                );

                const giveawayData = {
                    guild_id: message.guild.id,
                    guild_name: message.guild.name,
                    guild_icon_url: message.guild.iconURL({ size: 256 }),
                    channel_id: message.channel.id,
                    host_id: message.author.id,
                    prize,
                    winner_count: winnerCount,
                    ends_at: endsAt
                };

                const announcement = await message.channel.send({
                    embeds: [
                        createGiveawayEmbed(giveawayData)
                    ]
                });

                try {
                    await createGiveaway({
                        guildId: message.guild.id,
                        channelId: message.channel.id,
                        messageId: announcement.id,
                        hostId: message.author.id,
                        prize,
                        winnerCount,
                        endsAt
                    });

                    await announcement.react(EMOJI);
                } catch (error) {
                    await deleteGiveaway(announcement.id).catch(() => {});
                    await announcement.delete().catch(() => {});
                    throw error;
                }

                return;
            }

            // ======================================
            // END GIVEAWAY
            // ======================================

            if (subcommand === 'end') {
                const giveaway = await getTargetGiveaway(
                    message.guild.id,
                    args[1],
                    'active'
                );

                if (!giveaway) {
                    return message.channel.send({
                        embeds: [
                            responseEmbed('No active giveaway was found.')
                        ]
                    });
                }

                const result = await endGiveaway(client, giveaway);

                if (!result) {
                    return message.channel.send({
                        embeds: [
                            responseEmbed('This giveaway has already ended.')
                        ]
                    });
                }

                return message.channel.send({
                    embeds: [
                        responseEmbed(
                            `The giveaway for **${giveaway.prize}** has been ended.`
                        )
                    ]
                });
            }

            // ======================================
            // REROLL GIVEAWAY
            // ======================================

            if (subcommand === 'reroll') {
                const giveaway = await getTargetGiveaway(
                    message.guild.id,
                    args[1],
                    'ended'
                );

                if (!giveaway) {
                    return message.channel.send({
                        embeds: [
                            responseEmbed('No ended giveaway was found to reroll.')
                        ]
                    });
                }

                const result = await rerollGiveaway(
                    client,
                    giveaway
                );

                if (!result || result.winners.length === 0) {
                    return message.channel.send({
                        embeds: [
                            responseEmbed(
                                result?.message ||
                                'There are no new eligible entrants to reroll.'
                            )
                        ]
                    });
                }

                return;
            }

            // ======================================
            // DELETE GIVEAWAY
            // ======================================

            if (subcommand === 'delete') {
                const giveaway = await getTargetGiveaway(
                    message.guild.id,
                    args[1],
                    null
                );

                if (!giveaway) {
                    return message.channel.send({
                        embeds: [
                            responseEmbed('No giveaway was found to delete.')
                        ]
                    });
                }

                try {
                    const channel = await client.channels.fetch(
                        giveaway.channel_id
                    );

                    if (channel?.isTextBased()) {
                        const giveawayMessage =
                            await channel.messages.fetch(
                                giveaway.message_id
                            );

                        await giveawayMessage.delete();
                    }
                } catch {
                    // Continue deleting the database record.
                }

                await deleteGiveaway(giveaway.message_id);

                return message.channel.send({
                    embeds: [
                        responseEmbed(
                            `The giveaway for **${giveaway.prize}** has been deleted.`
                        )
                    ]
                });
            }

            // ======================================
            // UNKNOWN COMMAND
            // ======================================

            return message.channel.send({
                embeds: [
                    responseEmbed(
                        'Unknown giveaway command. Use `,gw` to view the commands.'
                    )
                ]
            });

        } catch (error) {
            console.error('[JURUMI] Giveaway command error:', error);

            return message.channel.send({
                embeds: [
                    responseEmbed(
                        'Something went wrong while processing this giveaway.'
                    )
                ]
            }).catch(() => {});
        }
    }
};
