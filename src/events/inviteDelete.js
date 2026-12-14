
import { Events } from 'discord.js';

import {
    sendLog,
    createLogEmbed
} from '../services/loggingService.js';

export default {
    name: Events.InviteDelete,

    async execute(invite, client) {
        try {
            const guild = invite.guild;

            if (!guild) return;

            await sendLog(
                client,
                guild,
                createLogEmbed(
                    'Invite Deleted',
                    `A server invite was deleted.`,
                    [
                        {
                            name: 'Invite Code',
                            value: `\`${invite.code}\``,
                            inline: true
                        },
                        {
                            name: 'Channel',
                            value: invite.channel
                                ? `${invite.channel}\n\`${invite.channel.id}\``
                                : 'Unknown',
                            inline: true
                        },
                        {
                            name: 'Created By',
                            value: invite.inviter
                                ? `${invite.inviter.tag}\n\`${invite.inviter.id}\``
                                : 'Unknown',
                            inline: true
                        },
                        {
                            name: 'Invite URL',
                            value: `https://discord.gg/${invite.code}`
                        }
                    ]
                )
            );

        } catch (error) {
            console.error('[JURUKAI LOGGING] Invite deletion logging failed:', error);
        }
    }
};
