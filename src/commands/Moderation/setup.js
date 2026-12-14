
import {
    ChannelType,
    EmbedBuilder,
    PermissionFlagsBits
} from 'discord.js';

import {
    getServerSetup,
    saveServerSetup
} from '../../database/serverSetup.js';

const WARNING = '<:warning:1562130172004540439>';

export default {
    name: 'setup',
    aliases: [],
    cooldown: 10,
    requiredPermission: PermissionFlagsBits.ManageGuild,

    async execute(client, message) {
        const guild = message.guild;

        if (
            !message.member.permissions.has(PermissionFlagsBits.ManageGuild)
        ) {
            return message.reply(`${WARNING} You need **Manage Server** to use this command.`);
        }

        const botMember = guild.members.me;

        if (
            !botMember.permissions.has([
                PermissionFlagsBits.ManageRoles,
                PermissionFlagsBits.ManageChannels
            ])
        ) {
            return message.reply(
                `${WARNING} Jurukai needs **Manage Roles** and **Manage Channels**.`
            );
        }

        try {
            const existing = await getServerSetup(guild.id);

            let jailRole = existing?.jail_role_id
                ? guild.roles.cache.get(existing.jail_role_id)
                : null;

            let jailChannel = existing?.jail_channel_id
                ? guild.channels.cache.get(existing.jail_channel_id)
                : null;

            let logsChannel = existing?.logs_channel_id
                ? guild.channels.cache.get(existing.logs_channel_id)
                : null;

            if (!jailRole) {
                jailRole = guild.roles.cache.find(
                    role => role.name.toLowerCase() === 'jailed'
                );

                if (!jailRole) {
                    jailRole = await guild.roles.create({
                        name: 'Jailed',
                        color: '#303030',
                        permissions: [],
                        reason: 'Jurukai server setup'
                    });
                }
            }

            if (!jailChannel) {
                jailChannel = guild.channels.cache.find(
                    channel =>
                        channel.name === 'jail' &&
                        channel.type === ChannelType.GuildText
                );

                if (!jailChannel) {
                    jailChannel = await guild.channels.create({
                        name: 'jail',
                        type: ChannelType.GuildText,
                        permissionOverwrites: [
                            {
                                id: guild.roles.everyone.id,
                                deny: [PermissionFlagsBits.ViewChannel]
                            },
                            {
                                id: jailRole.id,
                                allow: [
                                    PermissionFlagsBits.ViewChannel,
                                    PermissionFlagsBits.SendMessages,
                                    PermissionFlagsBits.ReadMessageHistory
                                ]
                            },
                            {
                                id: client.user.id,
                                allow: [
                                    PermissionFlagsBits.ViewChannel,
                                    PermissionFlagsBits.SendMessages,
                                    PermissionFlagsBits.ReadMessageHistory,
                                    PermissionFlagsBits.ManageChannels
                                ]
                            }
                        ],
                        reason: 'Jurukai server setup'
                    });
                }
            }

            if (!logsChannel) {
                logsChannel = guild.channels.cache.find(
                    channel =>
                        channel.name === 'logs' &&
                        channel.type === ChannelType.GuildText
                );

                if (!logsChannel) {
                    const staffRoles = guild.roles.cache
                        .filter(role =>
                            role.id !== guild.roles.everyone.id &&
                            (
                                role.permissions.has(PermissionFlagsBits.Administrator) ||
                                role.permissions.has(PermissionFlagsBits.ManageGuild)
                            )
                        )
                        .map(role => ({
                            id: role.id,
                            allow: [
                                PermissionFlagsBits.ViewChannel,
                                PermissionFlagsBits.SendMessages,
                                PermissionFlagsBits.ReadMessageHistory
                            ]
                        }));

                    logsChannel = await guild.channels.create({
                        name: 'logs',
                        type: ChannelType.GuildText,
                        permissionOverwrites: [
                            {
                                id: guild.roles.everyone.id,
                                deny: [PermissionFlagsBits.ViewChannel]
                            },
                            {
                                id: jailRole.id,
                                deny: [PermissionFlagsBits.ViewChannel]
                            },
                            {
                                id: client.user.id,
                                allow: [
                                    PermissionFlagsBits.ViewChannel,
                                    PermissionFlagsBits.SendMessages,
                                    PermissionFlagsBits.ReadMessageHistory
                                ]
                            },
                            ...staffRoles
                        ],
                        reason: 'Jurukai server setup'
                    });
                }
            }

            if (
                jailRole.position >= botMember.roles.highest.position
            ) {
                return message.reply(
                    `${WARNING} Move Jurukai's highest role above the Jailed role, then run setup again.`
                );
            }

            // Hide all existing regular channels from jailed members.
            for (const channel of guild.channels.cache.values()) {
                if (
                    channel.id === jailChannel.id ||
                    channel.id === logsChannel.id
                ) {
                    continue;
                }

                await channel.permissionOverwrites.edit(
                    jailRole,
                    {
                        ViewChannel: false
                    },
                    {
                        reason: 'Configure Jurukai jail restrictions'
                    }
                );
            }

            // Ensure the jail channel remains visible to jailed members.
            await jailChannel.permissionOverwrites.edit(jailRole, {
                ViewChannel: true,
                SendMessages: true,
                ReadMessageHistory: true
            });

            // Keep the logs channel hidden from jailed members.
            await logsChannel.permissionOverwrites.edit(jailRole, {
                ViewChannel: false
            });

            await saveServerSetup(guild.id, {
                jailRoleId: jailRole.id,
                jailChannelId: jailChannel.id,
                logsChannelId: logsChannel.id
            });

            return message.channel.send('👍');

        } catch (error) {
            console.error('[JURUKAI SETUP] Error:', error);

            return message.reply(
                `${WARNING} Setup could not be completed. Check Jurukai's role hierarchy and channel permissions.`
            );
        }
    }
};
