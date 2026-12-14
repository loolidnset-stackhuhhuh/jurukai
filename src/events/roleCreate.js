
import { Events, AuditLogEvent } from 'discord.js';
import { checkAntiNuke } from '../services/antinukeService.js';
import {
    sendLog,
    createLogEmbed
} from '../services/loggingService.js';

export default {
    name: Events.GuildRoleCreate,

    async execute(role, client) {
        const guild = role.guild;

        // Log role creation.
        await sendLog(
            client,
            guild,
            createLogEmbed(
                'Role Created',
                `A new role was created: **${role.name}**`,
                [
                    {
                        name: 'Role',
                        value: `${role}`,
                        inline: true
                    },
                    {
                        name: 'Role ID',
                        value: `\`${role.id}\``,
                        inline: true
                    },
                    {
                        name: 'Color',
                        value: role.hexColor,
                        inline: true
                    }
                ]
            )
        );

        // Preserve Anti-Nuke detection.
        try {
            const auditLogs = await guild.fetchAuditLogs({
                type: AuditLogEvent.RoleCreate,
                limit: 5,
            });

            const entry = auditLogs.entries.find(entry =>
                entry.target?.id === role.id &&
                Date.now() - entry.createdTimestamp < 15000
            );

            if (!entry?.executor) return;

            await checkAntiNuke({
                guild,
                executor: entry.executor,
                action: 'roleCreate',
                auditAction: AuditLogEvent.RoleCreate,
            });

        } catch (error) {
            console.error(
                '[ALTARE ANTINUKE] Role creation detection failed:',
                error
            );
        }
    },
};
