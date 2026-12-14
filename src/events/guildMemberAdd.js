
import { Events, AuditLogEvent } from 'discord.js';
import { checkAntiNuke } from '../services/antinukeService.js';
import {
    sendLog,
    createLogEmbed
} from '../services/loggingService.js';

export default {
    name: Events.GuildMemberAdd,

    async execute(member, client) {
        const guild = member.guild;

        // Log every member joining.
        await sendLog(
            client,
            guild,
            createLogEmbed(
                'Member Joined',
                `${member.user} joined the server.`,
                [
                    {
                        name: 'User',
                        value: `${member.user.tag}\n\`${member.id}\``,
                        inline: true
                    },
                    {
                        name: 'Account Created',
                        value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:F>`,
                        inline: true
                    },
                    {
                        name: 'Member Count',
                        value: `${guild.memberCount}`,
                        inline: true
                    }
                ]
            )
        );

        // Preserve existing Anti-Nuke bot-add detection.
        if (!member.user.bot) return;

        try {
            await new Promise(resolve => setTimeout(resolve, 1000));

            const auditLogs = await guild.fetchAuditLogs({
                type: AuditLogEvent.BotAdd,
                limit: 5,
            });

            const entry = auditLogs.entries.find(entry =>
                entry.target?.id === member.id &&
                Date.now() - entry.createdTimestamp < 15000
            );

            if (!entry?.executor) return;

            await checkAntiNuke({
                guild,
                executor: entry.executor,
                action: 'botAdd',
                auditAction: AuditLogEvent.BotAdd,
            });

        } catch (error) {
            console.error(
                '[ALTARE ANTINUKE] Bot addition detection failed:',
                error
            );
        }
    },
};
