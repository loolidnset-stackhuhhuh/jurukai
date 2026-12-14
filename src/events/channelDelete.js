
import { Events, AuditLogEvent } from 'discord.js';
import { checkAntiNuke } from '../services/antinukeService.js';
import {
    sendLog,
    createLogEmbed
} from '../services/loggingService.js';

export default {
    name: Events.ChannelDelete,

    async execute(channel, client) {
        if (!channel.guild) return;

        const guild = channel.guild;

        // Log channel deletion.
        await sendLog(
            client,
            guild,
            createLogEmbed(
                'Channel Deleted',
                `A channel was deleted: **${channel.name}**`,
                [
                    {
                        name: 'Channel Name',
                        value: channel.name,
                        inline: true
                    },
                    {
                        name: 'Channel ID',
                        value: `\`${channel.id}\``,
                        inline: true
                    },
                    {
                        name: 'Type',
                        value: `${channel.type}`,
                        inline: true
                    },
                    {
                        name: 'Previous Category',
                        value: channel.parent?.name || 'No category',
                        inline: true
                    }
                ]
            )
        );

        // Preserve Anti-Nuke channel deletion detection.
        try {
            const auditLogs = await guild.fetchAuditLogs({
                type: AuditLogEvent.ChannelDelete,
                limit: 5
            });

            const entry = auditLogs.entries.find(entry =>
                entry.target?.id === channel.id &&
                Date.now() - entry.createdTimestamp < 15000
            );

            if (!entry?.executor) return;

            await checkAntiNuke({
                guild,
                executor: entry.executor,
                action: 'channelDelete',
                auditAction: AuditLogEvent.ChannelDelete
            });

        } catch (error) {
            console.error(
                '[ALTARE ANTINUKE] Channel deletion detection failed:',
                error
            );
        }
    }
};
