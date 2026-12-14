
import {
    Events,
    AuditLogEvent,
    PermissionsBitField
} from 'discord.js';

import {
    checkAntiNuke
} from '../services/antinukeService.js';

import {
    sendLog,
    createLogEmbed
} from '../services/loggingService.js';

const DANGEROUS_PERMISSIONS = [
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
    'ManageGuildScheduledEvents',
    'ManageNicknames',
    'ViewAuditLog'
];

export default {
    name: Events.GuildRoleUpdate,

    async execute(oldRole, newRole, client) {
        const guild = newRole.guild;
        const changes = [];

        if (oldRole.name !== newRole.name) {
            changes.push({
                name: 'Name',
                value: `\`${oldRole.name}\` → \`${newRole.name}\``
            });
        }

        if (oldRole.hexColor !== newRole.hexColor) {
            changes.push({
                name: 'Color',
                value: `${oldRole.hexColor} → ${newRole.hexColor}`
            });
        }

        if (oldRole.position !== newRole.position) {
            changes.push({
                name: 'Position',
                value: `${oldRole.position} → ${newRole.position}`
            });
        }

        if (oldRole.hoist !== newRole.hoist) {
            changes.push({
                name: 'Displayed Separately',
                value: `${oldRole.hoist} → ${newRole.hoist}`
            });
        }

        if (oldRole.mentionable !== newRole.mentionable) {
            changes.push({
                name: 'Mentionable',
                value: `${oldRole.mentionable} → ${newRole.mentionable}`
            });
        }

        if (!oldRole.permissions.equals(newRole.permissions)) {
            const added = new PermissionsBitField(
                newRole.permissions.bitfield &
                ~oldRole.permissions.bitfield
            ).toArray();

            const removed = new PermissionsBitField(
                oldRole.permissions.bitfield &
                ~newRole.permissions.bitfield
            ).toArray();

            if (added.length) {
                changes.push({
                    name: 'Permissions Added',
                    value: added.join(', ').slice(0, 1000)
                });
            }

            if (removed.length) {
                changes.push({
                    name: 'Permissions Removed',
                    value: removed.join(', ').slice(0, 1000)
                });
            }
        }

        if (changes.length) {
            await sendLog(
                client,
                guild,
                createLogEmbed(
                    'Role Updated',
                    `The role ${newRole} was updated.`,
                    [
                        {
                            name: 'Role',
                            value: newRole.name,
                            inline: true
                        },
                        {
                            name: 'Role ID',
                            value: `\`${newRole.id}\``,
                            inline: true
                        },
                        ...changes.map(change => ({
                            name: change.name,
                            value: change.value || 'No details available',
                            inline: false
                        }))
                    ]
                )
            );
        }

        // Preserve Anti-Nuke dangerous-permission detection.
        try {
            const addedDangerousPermissions =
                DANGEROUS_PERMISSIONS.some(permissionName => {
                    const permission =
                        PermissionsBitField.Flags[permissionName];

                    if (permission === undefined) return false;

                    return (
                        newRole.permissions.has(permission) &&
                        !oldRole.permissions.has(permission)
                    );
                });

            if (!addedDangerousPermissions) return;

            const auditLogs = await guild.fetchAuditLogs({
                type: AuditLogEvent.RoleUpdate,
                limit: 5
            });

            const entry = auditLogs.entries.find(entry =>
                entry.target?.id === newRole.id &&
                Date.now() - entry.createdTimestamp < 15000
            );

            if (!entry?.executor) return;

            await checkAntiNuke({
                guild,
                executor: entry.executor,
                action: 'roleUpdate',
                auditAction: AuditLogEvent.RoleUpdate
            });

        } catch (error) {
            console.error(
                '[ALTARE ANTINUKE] Role permission detection failed:',
                error
            );
        }
    }
};
