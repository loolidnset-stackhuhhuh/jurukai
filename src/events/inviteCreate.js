
import { Events } from 'discord.js';

import {
    sendLog,
    createLogEmbed
} from '../services/loggingService.js';

export default {
    name: Events.InviteCreate,

    async execute(invite, client) {
        try {
            const guild = invite.guild;

            if (!guild) return;

            await sendLog(
                client,
                guild,
                createLogEmbed(
                    'Invite Created',
                    `A new server invite was created.`,
                    [
                        {
                            name: 'Invite Code',
                            value: `\`${invite.code}\``,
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
                            name: 'Channel',
                            value: invite.channel
                                ? `${invite.channel}\n\`${invite.channel.id}\``
                                : 'Unknown',
                            inline: true
                        },
                        {
                            name: 'Maximum Uses',
                            value: invite.maxUses === 0
                                ? 'Unlimited'
                                : String(invite.maxUses),
                            inline: true
                        },
                        {
                            name: 'Expires',
                            value: invite.expiresAt
                                ? `<t:${Math.floor(invite.expiresAt.getTime() / 1000)}:R>`
                                : 'Never',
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
            console.error('[JURUKAI LOGGING] Invite creation logging failed:', error);
        }
    }
};
