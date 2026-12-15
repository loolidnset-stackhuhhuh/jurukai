
import {
    EmbedBuilder,
    PermissionFlagsBits,
    ChannelType
} from 'discord.js';
import { getDatabase } from '../../database/connection.js';

const COLORS = {
    success: 0x57F287,
    warning: 0xFEE75C,
    error: 0xED4245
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
    'SendMessages',
    'SendMessagesInThreads',
    'CreatePublicThreads',
    'CreatePrivateThreads'
];

function makeEmbed(color, emoji, description) {
    return new EmbedBuilder()
        .setColor(color)
        .setDescription(`${emoji} ${description}`);
}

function isLockableChannel(channel) {
    return [
        ChannelType.GuildText,
        ChannelType.GuildAnnouncement,
        ChannelType.GuildForum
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

async function getBackup(guildId, channelId, action) {
    const db = getDatabase();

    const result = await db.query(`
        SELECT *
        FROM channel_permission_backups
        WHERE guild_id = $1
          AND channel_id = $2
          AND action = $3
    `, [guildId, channelId, action]);

    const backup = result.rows[0] || null;

    console.log(
        `[JURUKAI BACKUP] Lookup ${action}: guild=${guildId}, channel=${channelId}, found=${Boolean(backup)}`
    );

    return backup;
}

async function saveBackup(channel, action) {
    const db = getDatabase();

    const freshChannel = await channel.guild.channels.fetch(channel.id);

    if (!freshChannel) {
        throw new Error(`Could not fetch channel ${channel.id}.`);
    }

    const existing = freshChannel.permissionOverwrites.cache.get(
        freshChannel.guild.id
    );

    const overwriteData = existing
        ? {
            allow: existing.allow.bitfield.toString(),
            deny: existing.deny.bitfield.toString()
        }
        : null;

    const result = await db.query(`
        INSERT INTO channel_permission_backups (
            guild_id,
            channel_id,
            action,
            overwrite_data,
            overwrite_existed
        )
        VALUES ($1, $2, $3, $4::jsonb, $5)
        ON CONFLICT (guild_id, channel_id, action) DO NOTHING
        RETURNING channel_id
    `, [
        freshChannel.guild.id,
        freshChannel.id,
        action,
        overwriteData ? JSON.stringify(overwriteData) : null,
        Boolean(existing)
    ]);

    const verified = await getBackup(
        freshChannel.guild.id,
        freshChannel.id,
        action
    );

    if (!verified) {
        throw new Error(`Backup verification failed for ${freshChannel.id}.`);
    }

    console.log(
        `[JURUKAI BACKUP] ${result.rowCount > 0 ? 'SAVED' : 'EXISTING'} ${action}: channel=${freshChannel.id}`
    );

    return freshChannel;
}

async function deleteBackup(guildId, channelId, action) {
    const db = getDatabase();

    await db.query(`
        DELETE FROM channel_permission_backups
        WHERE guild_id = $1
          AND channel_id = $2
          AND action = $3
    `, [guildId, channelId, action]);

    console.log(
        `[JURUKAI BACKUP] Deleted ${action}: channel=${channelId}`
    );
}

/**
 * Convert the saved allow/deny bitfields into individual
 * permission states.
 *
 * true  = explicitly allowed
 * false = explicitly denied
 * null  = neutral (/)
 */
function getOriginalLockPermissions(overwriteData) {
    const allow = BigInt(overwriteData.allow || '0');
    const deny = BigInt(overwriteData.deny || '0');

    const restoredPermissions = {};

    for (const permissionName of LOCK_PERMISSIONS) {
        const permissionBit = PermissionFlagsBits[permissionName];

        if (permissionBit === undefined) {
            throw new Error(`Unknown permission: ${permissionName}`);
        }

        const bit = BigInt(permissionBit);

        if ((allow & bit) === bit) {
            restoredPermissions[permissionName] = true;
        } else if ((deny & bit) === bit) {
            restoredPermissions[permissionName] = false;
        } else {
            restoredPermissions[permissionName] = null;
        }
    }

    return restoredPermissions;
}

async function restoreBackup(channel, action) {
    const freshChannel = await channel.guild.channels.fetch(channel.id);

    if (!freshChannel) {
        throw new Error(`Could not fetch channel ${channel.id}.`);
    }

    const backup = await getBackup(
        freshChannel.guild.id,
        freshChannel.id,
        action
    );

    if (!backup) {
        return false;
    }

    if (backup.overwrite_existed && backup.overwrite_data) {
        if (action === 'lock') {
            const originalPermissions = getOriginalLockPermissions(
                backup.overwrite_data
            );

            await freshChannel.permissionOverwrites.edit(
                freshChannel.guild.id,
                originalPermissions
            );

            console.log(
                `[JURUKAI RESTORE] Restored original lock permissions: channel=${freshChannel.id}`,
                originalPermissions
            );
        } else if (action === 'hide') {
            const allow = BigInt(backup.overwrite_data.allow || '0');
            const deny = BigInt(backup.overwrite_data.deny || '0');
            const viewChannel = BigInt(PermissionFlagsBits.ViewChannel);

            let originalViewPermission = null;

            if ((allow & viewChannel) === viewChannel) {
                originalViewPermission = true;
            } else if ((deny & viewChannel) === viewChannel) {
                originalViewPermission = false;
            }

            await freshChannel.permissionOverwrites.edit(
                freshChannel.guild.id,
                {
                    ViewChannel: originalViewPermission
                }
            );
        }
    } else {
        const current = freshChannel.permissionOverwrites.cache.get(
            freshChannel.guild.id
        );

        if (current) {
            await freshChannel.permissionOverwrites.delete(
                freshChannel.guild.id
            );
        }
    }

    await deleteBackup(
        freshChannel.guild.id,
        freshChannel.id,
        action
    );

    console.log(
        `[JURUKAI RESTORE] Successfully restored ${action}: channel=${freshChannel.id}`
    );

    return true;
}

async function applyLock(channel) {
    const freshChannel = await saveBackup(channel, 'lock');

    await freshChannel.permissionOverwrites.edit(
        freshChannel.guild.id,
        {
            SendMessages: false,
            SendMessagesInThreads: false,
            CreatePublicThreads: false,
            CreatePrivateThreads: false
        }
    );

    console.log(
        `[JURUKAI LOCK] Successfully locked channel=${freshChannel.id}`
    );
}

async function applyHide(channel) {
    const freshChannel = await saveBackup(channel, 'hide');

    await freshChannel.permissionOverwrites.edit(
        freshChannel.guild.id,
        {
            ViewChannel: false
        }
    );
}

function getCommandName(message) {
    if (!message.content.startsWith(',')) return null;

    return message.content
        .slice(1)
        .trim()
        .split(/\s+/)[0]
        ?.toLowerCase();
}

async function sendError(channel, description) {
    return channel.send({
        embeds: [
            makeEmbed(COLORS.error, EMOJIS.deny, description)
        ]
    });
}

async function sendWarning(channel, description) {
    return channel.send({
        embeds: [
            makeEmbed(COLORS.warning, EMOJIS.warning, description)
        ]
    });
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
    handlesPermissions: true,
    description: 'Lock, unlock, hide, or unhide channels.',

    async execute(client, message) {
        const guild = message.guild;
        if (!guild) return;

        const command = getCommandName(message);
        if (!COMMANDS.includes(command)) return;

        const channel = message.channel;
        const botMember = guild.members.me;

        const isOwner = guild.ownerId === message.author.id;
        const hasPermission = message.member?.permissions.has(
            PermissionFlagsBits.ManageChannels
        );

        if (!isOwner && !hasPermission) {
            return sendWarning(
                channel,
                'You need the **Manage Channels** permission to use this command.'
            );
        }

        if (
            !botMember ||
            !botMember.permissions.has(PermissionFlagsBits.ManageChannels)
        ) {
            return sendError(
                channel,
                'I need the **Manage Channels** permission.'
            );
        }

        try {
            await initializeTable();

            if (command === 'lock') {
                if (!isLockableChannel(channel)) {
                    return sendWarning(
                        channel,
                        'This command can only be used in a text, announcement, or forum channel.'
                    );
                }

                await applyLock(channel);
                await message.react('🔒').catch(() => {});
                return;
            }

            if (command === 'unlock') {
                const restored = await restoreBackup(channel, 'lock');

                if (!restored) {
                    return sendWarning(
                        channel,
                        'This channel does not have a saved lock to undo.'
                    );
                }

                await message.react('🔓').catch(() => {});
                return;
            }

            if (command === 'serverlock') {
                const channels = await guild.channels.fetch();

                const targets = channels.filter(
                    item => item && isLockableChannel(item)
                );

                let successful = 0;
                let failed = 0;

                for (const target of targets.values()) {
                    try {
                        await applyLock(target);
                        successful++;
                    } catch (error) {
                        failed++;

                        console.error(
                            `[JURUKAI SERVERLOCK] Failed channel=${target.id}:`,
                            error
                        );
                    }
                }

                console.log(
                    `[JURUKAI SERVERLOCK] Finished. Successful=${successful}, Failed=${failed}`
                );

                await message.react('🔒').catch(() => {});
                return;
            }

            if (command === 'serverunlock') {
                const channels = await guild.channels.fetch();

                let restored = 0;
                let failed = 0;

                for (const target of channels.values()) {
                    if (!target || !isLockableChannel(target)) continue;

                    try {
                        if (await restoreBackup(target, 'lock')) {
                            restored++;
                        }
                    } catch (error) {
                        failed++;

                        console.error(
                            `[JURUKAI SERVERUNLOCK] Failed channel=${target.id}:`,
                            error
                        );
                    }
                }

                console.log(
                    `[JURUKAI SERVERUNLOCK] Finished. Restored=${restored}, Failed=${failed}`
                );

                if (restored === 0 && failed > 0) {
                    return sendError(
                        channel,
                        'I found errors while trying to restore channel permissions. Check the Altare logs.'
                    );
                }

                if (restored === 0) {
                    return sendWarning(
                        channel,
                        'There are no saved server locks to undo.'
                    );
                }

                await message.react('🔓').catch(() => {});
                return;
            }

            if (command === 'hide') {
                const reply = await channel.send({
                    embeds: [
                        makeEmbed(
                            COLORS.success,
                            EMOJIS.approve,
                            `${channel} has been hidden from @everyone.`
                        )
                    ]
                });

                try {
                    await applyHide(channel);
                } catch (error) {
                    await reply.delete().catch(() => {});
                    throw error;
                }

                return;
            }

            if (command === 'uhide') {
                const restored = await restoreBackup(channel, 'hide');

                if (!restored) {
                    return sendWarning(
                        channel,
                        'This channel does not have a saved hide to undo.'
                    );
                }

                return channel.send({
                    embeds: [
                        makeEmbed(
                            COLORS.success,
                            EMOJIS.approve,
                            `${channel} is visible again with its previous permissions restored.`
                        )
                    ]
                });
            }
        } catch (error) {
            console.error('[JURUKAI CHANNEL CONTROL] Error:', error);

            return sendError(
                channel,
                'The channel operation failed. Check my permissions and try again.'
            );
        }
    }
};
