
import { Events, AuditLogEvent } from 'discord.js';
import { checkAntiNuke } from '../services/antinukeService.js';
import {
    sendLog,
    createLogEmbed
} from '../services/loggingService.js';

export default {
    name: Events.GuildMemberRemove,

    async execute(member, client) {
        const guild = member.guild;

        // Log the member leaving.
        await sendLog(
            client,
            guild,
            createLogEmbed(
                'Member Left',
                `${member.user.tag} left the server.`,
                [
                    {
                        name: 'User',
                        value: `${member.user.tag}\n\`${member.id}\``,
                        inline: true
                    },
                    {
                        name: 'Member Count',
                        value: `${guild.memberCount}`,
                        inline: true
                    },
                    {
                        name: 'Roles',
                        value: member.roles.cache
                            .filter(role => role.id !== guild.id)
                            .map(role => role.name)
                            .join(', ')
                            .slice(0, 1000) || 'No roles available',
                        inline: false
                    }
                ]
            )
        );

        // Preserve existing Anti-Nuke kick detection.
        try {
            const auditLogs = await guild.fetchAuditLogs({
                type: AuditLogEvent.MemberKick,
                limit: 5,
            });

            const entry = auditLogs.entries.find(entry =>
                entry.target?.id === member.id &&
                Date.now() - entry.createdTimestamp < 10000
            );

            if (!entry?.executor) return;

            await checkAntiNuke({
                guild,
                executor: entry.executor,
                action: 'kick',
                auditAction: AuditLogEvent.MemberKick,
            });

        } catch (error) {
            console.error(
                '[ALTARE ANTINUKE] Kick detection failed:',
                error
            );
        }
    },
};
