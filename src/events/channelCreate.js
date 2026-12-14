
import { Events, AuditLogEvent } from 'discord.js';
import { checkAntiNuke } from '../services/antinukeService.js';
import {
    sendLog,
    createLogEmbed
} from '../services/loggingService.js';

export default {
    name: Events.ChannelCreate,

    async execute(channel, client) {
        if (!channel.guild) return;

        const guild = channel.guild;

        // Log channel creation.
        await sendLog(
            client,
            guild,
            createLogEmbed(
                'Channel Created',
                `A channel was created: ${channel}`,
                [
                    {
                        name: 'Channel',
                        value: `${channel.name}\n\`${channel.id}\``,
                        inline: true
                    },
                    {
                        name: 'Type',
                        value: `${channel.type}`,
                        inline: true
                    },
                    {
                        name: 'Category',
                        value: channel.parent?.name || 'No category',
                        inline: true
                    }
                ]
            )
        );

        // Preserve Anti-Nuke channel creation detection.
        try {
            const auditLogs = await guild.fetchAuditLogs({
                type: AuditLogEvent.ChannelCreate,
                limit: 5,
            });

            const entry = auditLogs.entries.find(entry =>
                entry.target?.id === channel.id &&
                Date.now() - entry.createdTimestamp < 15000
            );

            if (!entry?.executor) return;

            await checkAntiNuke({
                guild,
                executor: entry.executor,
                action: 'channelCreate',
                auditAction: AuditLogEvent.ChannelCreate,
            });

        } catch (error) {
            console.error(
                '[ALTARE ANTINUKE] Channel creation detection failed:',
                error
            );
        }
    },
};
