
import { Events, AuditLogEvent } from 'discord.js';
import { checkAntiNuke } from '../services/antinukeService.js';
import {
    sendLog,
    createLogEmbed
} from '../services/loggingService.js';

export default {
    name: Events.GuildBanAdd,

    async execute(ban, client) {
        const guild = ban.guild;

        let executor = null;

        try {
            const auditLogs = await guild.fetchAuditLogs({
                type: AuditLogEvent.MemberBanAdd,
                limit: 5,
            });

            const entry = auditLogs.entries.find(entry =>
                entry.target?.id === ban.user.id &&
                Date.now() - entry.createdTimestamp < 15000
            );

            executor = entry?.executor || null;

            await sendLog(
                client,
                guild,
                createLogEmbed(
                    'Member Banned',
                    `${ban.user.tag} was banned from the server.`,
                    [
                        {
                            name: 'User',
                            value: `${ban.user.tag}\n\`${ban.user.id}\``,
                            inline: true
                        },
                        {
                            name: 'Moderator',
                            value: executor
                                ? `${executor.tag}\n\`${executor.id}\``
                                : 'Unknown',
                            inline: true
                        },
                        {
                            name: 'Reason',
                            value: ban.reason || entry?.reason || 'No reason provided',
                            inline: false
                        }
                    ]
                )
            );

            if (!executor) return;

            await checkAntiNuke({
                guild,
                executor,
                action: 'ban',
                auditAction: AuditLogEvent.MemberBanAdd,
            });

        } catch (error) {
            console.error(
                '[ALTARE ANTINUKE] Ban detection failed:',
                error
            );
        }
    },
};
