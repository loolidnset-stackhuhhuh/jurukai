
import {
    Events,
    AuditLogEvent,
    PermissionsBitField
} from 'discord.js';

import { checkAntiNuke } from '../services/antinukeService.js';

import {
    sendLog,
    createLogEmbed
} from '../services/loggingService.js';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function getOverwriteModerator(guild, channelId, targetId) {
    try {
        const logs = await guild.fetchAuditLogs({
            type: AuditLogEvent.ChannelOverwriteUpdate,
            limit: 10
        });

        const entry = logs.entries.find(entry =>
            Date.now() - entry.createdTimestamp < 15000 &&
            (
                entry.extra?.channel?.id === channelId ||
                (
                    entry.target?.id === targetId &&
                    entry.extra?.channel?.id === channelId
                )
            )
        );

        return entry || null;
    } catch {
        return null;
    }
}

function isLocked(channel, permission) {
    const overwrite = channel.permissionOverwrites?.cache.get(
        channel.guild.id
    );

    return overwrite?.deny.has(permission) || false;
}

export default {
    name: Events.ChannelUpdate,

    async execute(oldChannel, newChannel, client) {
        if (!newChannel.guild) return;

        const guild = newChannel.guild;
        const changes = [];

        // Channel name.
        if (oldChannel.name !== newChannel.name) {
            changes.push({
                name: 'Name',
                value: `\`${oldChannel.name}\` → \`${newChannel.name}\``
            });
        }

        // Channel topic.
        if (oldChannel.topic !== newChannel.topic) {
            changes.push({
                name: 'Topic',
                value: `Before: ${oldChannel.topic || 'None'}\nAfter: ${newChannel.topic || 'None'}`
            });
        }

        // Category.
        if (oldChannel.parentId !== newChannel.parentId) {
            changes.push({
                name: 'Category',
                value: `${oldChannel.parent?.name || 'None'} → ${newChannel.parent?.name || 'None'}`
            });
        }

        // Slowmode.
        if (
            'rateLimitPerUser' in oldChannel &&
            oldChannel.rateLimitPerUser !== newChannel.rateLimitPerUser
        ) {
            changes.push({
                name: 'Slowmode',
                value: `${oldChannel.rateLimitPerUser}s → ${newChannel.rateLimitPerUser}s`
            });
        }

        // Detect text-channel and voice-channel locks.
        const isVoiceChannel =
            oldChannel.isVoiceBased?.() ||
            newChannel.isVoiceBased?.();

        const lockPermission = isVoiceChannel
            ? PermissionsBitField.Flags.Connect
            : PermissionsBitField.Flags.SendMessages;

        const wasLocked = isLocked(oldChannel, lockPermission);
        const isNowLocked = isLocked(newChannel, lockPermission);

        if (wasLocked !== isNowLocked) {
            await wait(1000);

            const everyoneOverwrite =
                newChannel.permissionOverwrites.cache.get(guild.id);

            const entry = await getOverwriteModerator(
                guild,
                newChannel.id,
                everyoneOverwrite?.id || guild.id
            );

            const action = isVoiceChannel
                ? (isNowLocked ? 'Voice Channel Locked' : 'Voice Channel Unlocked')
                : (isNowLocked ? 'Text Channel Locked' : 'Text Channel Unlocked');

            await sendLog(
                client,
                guild,
                createLogEmbed(
                    action,
                    `${newChannel} was ${isNowLocked ? 'locked' : 'unlocked'}.`,
                    [
                        {
                            name: 'Channel',
                            value: `${newChannel.name}\n\`${newChannel.id}\``,
                            inline: true
                        },
                        {
                            name: 'Moderator',
                            value: entry?.executor
                                ? `${entry.executor.tag}\n\`${entry.executor.id}\``
                                : 'Unknown',
                            inline: true
                        },
                        {
                            name: 'Action',
                            value: isNowLocked ? 'Locked' : 'Unlocked',
                            inline: true
                        },
                        {
                            name: 'Reason',
                            value: entry?.reason || 'No reason provided'
                        }
                    ]
                )
            );
        }

        // Other permission overwrite changes.
        if (
            oldChannel.permissionOverwrites?.cache &&
            newChannel.permissionOverwrites?.cache
        ) {
            const oldOverwrites = oldChannel.permissionOverwrites.cache;
            const newOverwrites = newChannel.permissionOverwrites.cache;

            const overwriteChanges = [];

            for (const [id, overwrite] of newOverwrites) {
                const previous = oldOverwrites.get(id);

                if (!previous) {
                    overwriteChanges.push(`Overwrite added for \`${id}\``);
                    continue;
                }

                if (
                    previous.allow.bitfield !== overwrite.allow.bitfield ||
                    previous.deny.bitfield !== overwrite.deny.bitfield
                ) {
                    overwriteChanges.push(`Permissions changed for \`${id}\``);
                }
            }

            for (const [id] of oldOverwrites) {
                if (!newOverwrites.has(id)) {
                    overwriteChanges.push(`Overwrite removed for \`${id}\``);
                }
            }

            if (overwriteChanges.length) {
                changes.push({
                    name: 'Permission Overwrites',
                    value: overwriteChanges.join('\n').slice(0, 1000)
                });
            }
        }

        // General channel changes.
        if (changes.length) {
            await sendLog(
                client,
                guild,
                createLogEmbed(
                    'Channel Updated',
                    `The channel ${newChannel} was updated.`,
                    [
                        {
                            name: 'Channel',
                            value: `${newChannel.name}\n\`${newChannel.id}\``,
                            inline: true
                        },
                        ...changes.map(change => ({
                            name: change.name,
                            value: change.value.slice(0, 1000),
                            inline: false
                        }))
                    ].slice(0, 25)
                )
            );
        }

        // Preserve existing Anti-Nuke permission detection.
        try {
            if (
                !oldChannel.permissionOverwrites?.cache ||
                !newChannel.permissionOverwrites?.cache
            ) return;

            let dangerousPermissionAdded = false;

            for (const [id, newOverwrite] of newChannel.permissionOverwrites.cache) {
                const oldOverwrite =
                    oldChannel.permissionOverwrites.cache.get(id);

                const oldAllow = oldOverwrite?.allow.bitfield ?? 0n;
                const newAllow = newOverwrite.allow.bitfield;

                const addedPermissions = new PermissionsBitField(
                    newAllow & ~oldAllow
                ).toArray();

                const dangerousPermissions = [
                    'Administrator',
                    'ManageGuild',
                    'ManageRoles',
                    'ManageChannels',
                    'ManageWebhooks',
                    'BanMembers',
                    'KickMembers',
                    'ManageMessages',
                    'ManageThreads',
                    'ModerateMembers',
                    'MentionEveryone',
                    'ManageEvents',
                    'ManageGuildExpressions',
                    'ManageNicknames',
                    'ViewAuditLog'
                ];

                if (
                    addedPermissions.some(permission =>
                        dangerousPermissions.includes(permission)
                    )
                ) {
                    dangerousPermissionAdded = true;
                    break;
                }
            }

            if (!dangerousPermissionAdded) return;

            const auditLogs = await guild.fetchAuditLogs({
                type: AuditLogEvent.ChannelUpdate,
                limit: 5
            });

            const entry = auditLogs.entries.find(entry =>
                entry.target?.id === newChannel.id &&
                Date.now() - entry.createdTimestamp < 15000
            );

            if (!entry?.executor) return;

            await checkAntiNuke({
                guild,
                executor: entry.executor,
                action: 'channelUpdate',
                auditAction: AuditLogEvent.ChannelUpdate
            });

        } catch (error) {
            console.error(
                '[ALTARE ANTINUKE] Channel permission detection failed:',
                error
            );
        }
    }
};
