
import { Events } from 'discord.js';
import {
    sendLog,
    createLogEmbed
} from '../services/loggingService.js';

function shorten(value, limit = 1000) {
    if (!value) return '*No message content available.*';

    return value.length > limit
        ? value.slice(0, limit - 3) + '...'
        : value;
}

export default {
    name: Events.MessageUpdate,

    async execute(oldMessage, newMessage, client) {
        if (!newMessage.guild) return;

        let before = oldMessage;
        let after = newMessage;

        if (before.partial) {
            before = await before.fetch().catch(() => null);
        }

        if (after.partial) {
            after = await after.fetch().catch(() => null);
        }

        if (!after) return;

        const oldContent = before?.content || '';
        const newContent = after.content || '';

        // Ignore updates that do not change message text.
        if (oldContent === newContent) return;

        await sendLog(
            client,
            newMessage.guild,
            createLogEmbed(
                'Message Edited',
                `A message by ${after.author || 'an unknown user'} was edited in ${after.channel || 'an unknown channel'}.`,
                [
                    {
                        name: 'Author',
                        value: after.author
                            ? `${after.author.tag} (${after.author.id})`
                            : 'Unknown author',
                        inline: false
                    },
                    {
                        name: 'Before',
                        value: shorten(oldContent),
                        inline: false
                    },
                    {
                        name: 'After',
                        value: shorten(newContent),
                        inline: false
                    },
                    {
                        name: 'Message',
                        value: `[Jump to message](${after.url})`,
                        inline: false
                    }
                ]
            )
        );
    }
};
