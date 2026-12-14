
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

export default {
    name: Events.ChannelUpdate,

    async execute(oldChannel, newChannel, client) {
        if (!newChannel.guild) return;

        const guild = newChannel.guild;
        const changes = [];

        if (oldChannel.name !== newChannel.name) {
            changes.push({
                name: 'Name',
                value: `\`${oldChannel.name}\` → \`${newChannel.name}\``
            });
        }

        if (oldChannel.topic !== newChannel.topic) {
            changes.push({
                name: 'Topic',
                value: `Before: ${oldChannel.topic || 'None'}\nAfter: ${newChannel.topic || 'None'}`
            });
        }

        if (oldChannel.parentId !== newChannel.parentId) {
            changes.push({
                name: 'Category',
                value: `${oldChannel.parent?.name || 'None'} → ${newChannel.parent?.name || 'None'}`
            });
        }

        if (
            'rateLimitPerUser' in oldChannel &&
            oldChannel.rateLimitPerUser !== newChannel.rateLimitPerUser
        ) {
            changes.push({
                name: 'Slowmode',
                value: `${oldChannel.rateLimitPerUser}s → ${newChannel.rateLimitPerUser}s`
            });
        }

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
                    ]
                )
            );
        }

        // Preserve Anti-Nuke permission-change detection.
        try {
            if (
                !oldChannel.permissionOverwrites?.cache ||
                !newChannel.permissionOverwrites?.cache
            ) return;

            let dangerousPermissionAdded = false;

            for (const [id, newOverwrite] of newChannel.permissionOverwrites.cache) {
                const oldOverwrite = oldChannel.permissionOverwrites.cache.get(id);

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
