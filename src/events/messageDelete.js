
import { Events } from 'discord.js';
import {
    sendLog,
    createLogEmbed
} from '../services/loggingService.js';
import { getServerSetup } from '../database/serverSetup.js';

function shorten(value, limit = 1000) {
    if (!value) return '*No message content available.*';
    return value.length > limit
        ? value.slice(0, limit - 3) + '...'
        : value;
}

export default {
    name: Events.MessageDelete,

    async execute(message, client) {
        if (!message.guild) return;

        // Ignore deletions inside the configured logs channel.
        const settings = await getServerSetup(message.guild.id).catch(() => null);

        if (
            settings?.logs_channel_id &&
            message.channelId === settings.logs_channel_id
        ) {
            return;
        }

        let deletedMessage = message;

        if (message.partial) {
            deletedMessage = await message.fetch().catch(() => null);
        }

        const author = deletedMessage?.author || message.author;
        const channel = message.channel;

        const fields = [
            {
                name: 'Author',
                value: author
                    ? `${author.tag} (${author.id})`
                    : 'Unknown author',
                inline: true
            },
            {
                name: 'Channel',
                value: channel ? `${channel}` : 'Unknown channel',
                inline: true
            },
            {
                name: 'Message ID',
                value: message.id,
                inline: false
            },
            {
                name: 'Content',
                value: shorten(deletedMessage?.content),
                inline: false
            }
        ];

        const attachments = deletedMessage?.attachments;

        if (attachments?.size) {
            fields.push({
                name: 'Attachments',
                value: shorten(
                    attachments.map(file => file.url).join('\n'),
                    1000
                ),
                inline: false
            });
        }

        await sendLog(
            client,
            message.guild,
            createLogEmbed(
                'Message Deleted',
                'A message was deleted.',
                fields
            )
        );
    }
};
