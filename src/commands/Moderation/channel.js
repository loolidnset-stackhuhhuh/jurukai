
import {
    EmbedBuilder,
    PermissionFlagsBits,
    ChannelType
} from 'discord.js';
import { getDatabase } from '../../database/connection.js';

const COLORS = {
    success: 0x57F287,
    warning: 0xFEE75C,
    error: 0xED4245,
    dashboard: 0x282A2E
};

const EMOJIS = {
    approve: '<:approve:1562121487165558947>',
    warning: '<:warning:1562130172004540439>',
    deny: '<:deny:1562121610813513871>'
};

const COMMANDS = [
    'lock',
    'unlock',
    'serverlock',
    'serverunlock',
    'hide',
    'uhide'
];

const LOCK_PERMISSIONS = [
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.SendMessagesInThreads,
    PermissionFlagsBits.CreatePublicThreads,
    PermissionFlagsBits.CreatePrivateThreads
];

function embed(color, emoji, description) {
    return new EmbedBuilder()
        .setColor(color)
        .setDescription(`${emoji} ${description}`);
}

function isTextChannel(channel) {
    return [
        ChannelType.GuildText,
        ChannelType.GuildAnnouncement
    ].includes(channel.type);
}

async function initializeTable() {
    const db = getDatabase();

    await db.query(`
        CREATE TABLE IF NOT EXISTS channel_permission_backups (
            guild_id VARCHAR(20) NOT NULL,
            channel_id VARCHAR(20) NOT NULL,
            action VARCHAR(20) NOT NULL,
            overwrite_data JSONB,
            overwrite_existed BOOLEAN NOT NULL DEFAULT FALSE,
            PRIMARY KEY (guild_id, channel_id, action)
        );
    `);
}

async function saveBackup(channel, action) {
    const db = getDatabase();

    const existing = channel.permissionOverwrites.cache.get(
        channel.guild.id
    );

    await db.query(`
        INSERT INTO channel_permission_backups (
            guild_id,
            channel_id,
            action,
            overwrite_data,
            overwrite_existed
        )
        VALUES ($1, $2, $3, $4::jsonb, $5)
        ON CONFLICT (guild_id, channel_id, action)
        DO NOTHING
    `, [
        channel.guild.id,
        channel.id,
        action,
        existing ? JSON.stringify({
            allow: existing.allow.bitfield.toString(),
            deny: existing.deny.bitfield.toString()
        }) : null,
        Boolean(existing)
    ]);
}

async function getBackup(guildId, channelId, action) {
    const db = getDatabase();

    const result = await db.query(`
        SELECT *
        FROM channel_permission_backups
        WHERE guild_id = $1
        AND channel_id = $2
        AND action = $3
    `, [guildId, channelId, action]);

    return result.rows[0] || null;
}

async function deleteBackup(guildId, channelId, action) {
    const db = getDatabase();

    await db.query(`
        DELETE FROM channel_permission_backups
        WHERE guild_id = $1
        AND channel_id = $2
        AND action = $3
    `, [guildId, channelId, action]);
}

async function restoreBackup(channel, action) {
    const backup = await getBackup(
        channel.guild.id,
        channel.id,
        action
    );

    if (!backup) return false;

    if (backup.overwrite_existed && backup.overwrite_data) {
        await channel.permissionOverwrites.edit(
            channel.guild.id,
            {
                allow: BigInt(backup.overwrite_data.allow),
                deny: BigInt(backup.overwrite_data.deny)
            }
        );
    } else {
        const current = channel.permissionOverwrites.cache.get(
            channel.guild.id
        );

        if (current) {
            await channel.permissionOverwrites.delete(
                channel.guild.id
            );
        }
    }

    await deleteBackup(
        channel.guild.id,
        channel.id,
        action
    );

    return true;
}

async function applyLock(channel) {
    await saveBackup(channel, 'lock');

    await channel.permissionOverwrites.edit(
        channel.guild.id,
        {
            SendMessages: false,
            SendMessagesInThreads: false,
            CreatePublicThreads: false,
            CreatePrivateThreads: false
        }
    );
}

async function applyHide(channel) {
    await saveBackup(channel, 'hide');

    await channel.permissionOverwrites.edit(
        channel.guild.id,
        {
            ViewChannel: false
        }
    );
}

function getCommandName(message) {
    const prefix = ',';

    if (!message.content.startsWith(prefix)) return null;

    return message.content
        .slice(prefix.length)
        .trim()
        .split(/\s+/)[0]
        ?.toLowerCase();
}

export default {
    name: 'lock',
    aliases: [
        'unlock',
        'serverlock',
        'serverunlock',
        'hide',
        'uhide'
    ],
    cooldown: 3,
    requiredPermission: PermissionFlagsBits.ManageChannels,
    description: 'Lock, unlock, hide, or unhide channels.',

    async execute(client, message) {
        const guild = message.guild;

        if (!guild) return;

        const command = getCommandName(message);

        if (!COMMANDS.includes(command)) return;

        const channel = message.channel;
        const botMember = guild.members.me;

        if (
            !botMember ||
            !botMember.permissions.has(
                PermissionFlagsBits.ManageChannels
            )
        ) {
            return message.channel.send({
                embeds: [
                    embed(
                        COLORS.error,
                        EMOJIS.deny,
                        'I need the **Manage Channels** permission.'
                    )
                ]
            });
        }

        try {
            await initializeTable();

            // LOCK CURRENT CHANNEL
            if (command === 'lock') {
                if (!isTextChannel(channel)) {
                    return message.channel.send({
                        embeds: [
                            embed(
                                COLORS.warning,
                                EMOJIS.warning,
                                'This command can only be used in a text or announcement channel.'
                            )
                        ]
                    });
                }

                await applyLock(channel);

                return message.channel.send({
                    embeds: [
                        embed(
                            COLORS.success,
                            EMOJIS.approve,
                            `${channel} has been locked. Members cannot send messages or create public/private threads.`
                        )
                    ]
                });
            }

            // UNLOCK CURRENT CHANNEL
            if (command === 'unlock') {
                const restored = await restoreBackup(
                    channel,
                    'lock'
                );

                if (!restored) {
                    return message.channel.send({
                        embeds: [
                            embed(
                                COLORS.warning,
                                EMOJIS.warning,
                                'This channel does not have a saved lock to undo.'
                            )
                        ]
                    });
                }

                return message.channel.send({
                    embeds: [
                        embed(
                            COLORS.success,
                            EMOJIS.approve,
                            `${channel} has been unlocked. Its previous permissions have been restored.`
                        )
                    ]
                });
            }

            // LOCK ALL SERVER TEXT CHANNELS
            if (command === 'serverlock') {
                const channels = await guild.channels.fetch();

                const targets = channels.filter(
                    item => item && isTextChannel(item)
                );

                let completed = 0;
                let failed = 0;

                for (const target of targets.values()) {
                    try {
                        await applyLock(target);
                        completed++;
                    } catch (error) {
                        failed++;
                        console.error(
                            `[JURUKAI SERVERLOCK] ${target.id}:`,
                            error
                        );
                    }
                }

                return message.channel.send({
                    embeds: [
                        embed(
                            failed ? COLORS.warning : COLORS.success,
                            failed ? EMOJIS.warning : EMOJIS.approve,
                            `Server lock completed.\n\n**Locked:** ${completed} channels\n**Failed:** ${failed} channels`
                        )
                    ]
                });
            }

            // UNLOCK ALL SERVER TEXT CHANNELS
            if (command === 'serverunlock') {
                const channels = await guild.channels.fetch();

                let completed = 0;
                let failed = 0;

                for (const target of channels.values()) {
                    if (!target || !isTextChannel(target)) continue;

                    try {
                        const restored = await restoreBackup(
                            target,
                            'lock'
                        );

                        if (restored) completed++;
                    } catch (error) {
                        failed++;
                        console.error(
                            `[JURUKAI SERVERUNLOCK] ${target.id}:`,
                            error
                        );
                    }
                }

                return message.channel.send({
                    embeds: [
                        embed(
                            failed ? COLORS.warning : COLORS.success,
                            failed ? EMOJIS.warning : EMOJIS.approve,
                            `Server unlock completed.\n\n**Restored:** ${completed} channels\n**Failed:** ${failed} channels`
                        )
                    ]
                });
            }

            // HIDE CURRENT CHANNEL
            if (command === 'hide') {
                await applyHide(channel);

                return message.channel.send({
                    embeds: [
                        embed(
                            COLORS.success,
                            EMOJIS.approve,
                            `${channel} has been hidden from @everyone.`
                        )
                    ]
                });
            }

            // UNHIDE CURRENT CHANNEL
            if (command === 'uhide') {
                const restored = await restoreBackup(
                    channel,
                    'hide'
                );

                if (!restored) {
                    return message.channel.send({
                        embeds: [
                            embed(
                                COLORS.warning,
                                EMOJIS.warning,
                                'This channel does not have a saved hide to undo.'
                            )
                        ]
                    });
                }

                return message.channel.send({
                    embeds: [
                        embed(
                            COLORS.success,
                            EMOJIS.approve,
                            `${channel} is visible again with its previous permissions restored.`
                        )
                    ]
                });
            }

        } catch (error) {
            console.error('[JURUKAI CHANNEL CONTROL] Error:', error);

            return message.channel.send({
                embeds: [
                    embed(
                        COLORS.error,
                        EMOJIS.deny,
                        'The channel operation failed. Check my permissions and try again.'
                    )
                ]
            });
        }
    }
};
