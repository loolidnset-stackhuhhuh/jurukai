
import {
    ChannelType,
    EmbedBuilder,
    PermissionFlagsBits
} from 'discord.js';

import {
    getServerSetup,
    saveServerSetup
} from '../../database/serverSetup.js';

const COLORS = {
    loading: 0xA9A9A9,
    success: 0x57F287,
    warning: 0xFEE75C,
    error: 0xED4245
};

const EMOJIS = {
    loading: '<a:loading:1579056603301154826>',
    success: '<:approve:1562121487165558947>',
    warning: '<:warning:1562130172004540439>',
    error: '<:deny:1562121610813513871>'
};

function createEmbed(color, description) {
    return new EmbedBuilder()
        .setColor(color)
        .setDescription(description);
}

export default {
    name: 'setup',
    aliases: [],
    cooldown: 10,
    requiredPermission: PermissionFlagsBits.ManageGuild,

    async execute(client, message) {
        const guild = message.guild;

        if (!guild) return;

        const loadingMessage = await message.channel.send({
            embeds: [
                createEmbed(COLORS.loading, EMOJIS.loading)
            ]
        });

        const showWarning = async (description) => {
            return loadingMessage.edit({
                embeds: [
                    createEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} ${description}`
                    )
                ]
            });
        };

        const showError = async (description) => {
            return loadingMessage.edit({
                embeds: [
                    createEmbed(
                        COLORS.error,
                        `${EMOJIS.error} ${description}`
                    )
                ]
            });
        };

        try {
            if (
                !message.member.permissions.has(
                    PermissionFlagsBits.ManageGuild
                )
            ) {
                return showWarning(
                    'You need **Manage Server** to use this command.'
                );
            }

            const botMember = await guild.members.fetchMe();

            if (
                !botMember.permissions.has([
                    PermissionFlagsBits.ManageRoles,
                    PermissionFlagsBits.ManageChannels
                ])
            ) {
                return showWarning(
                    'Jurukai needs **Manage Roles** and **Manage Channels**.'
                );
            }

            await guild.roles.fetch();
            await guild.channels.fetch();

            const existing = await getServerSetup(guild.id);

            // Find or create the Jailed role.
            let jailRole = existing?.jail_role_id
                ? guild.roles.cache.get(existing.jail_role_id)
                : null;

            if (!jailRole) {
                jailRole = guild.roles.cache.find(
                    role => role.name.toLowerCase() === 'jailed'
                );
            }

            if (!jailRole) {
                jailRole = await guild.roles.create({
                    name: 'Jailed',
                    color: '#303030',
                    permissions: [],
                    reason: 'Jurukai server setup'
                });
            }

            if (
                jailRole.position >= botMember.roles.highest.position
            ) {
                return showWarning(
                    "Move Jurukai's highest role above the **Jailed** role, then run setup again."
                );
            }

            // Find or create the Jurukai Logs category.
            let logsCategory = guild.channels.cache.find(
                channel =>
                    channel.type === ChannelType.GuildCategory &&
                    channel.name.toLowerCase() === 'jurukai logs'
            );

            const staffRoles = guild.roles.cache
                .filter(role =>
                    role.id !== guild.roles.everyone.id &&
                    (
                        role.permissions.has(
                            PermissionFlagsBits.Administrator
                        ) ||
                        role.permissions.has(
                            PermissionFlagsBits.ManageGuild
                        )
                    )
                )
                .map(role => ({
                    id: role.id,
                    allow: [
                        PermissionFlagsBits.ViewChannel,
                        PermissionFlagsBits.ReadMessageHistory
                    ]
                }));

            const categoryOverwrites = [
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
                        PermissionFlagsBits.ReadMessageHistory,
                        PermissionFlagsBits.ManageChannels
                    ]
                },
                ...staffRoles
            ];

            if (!logsCategory) {
                logsCategory = await guild.channels.create({
                    name: 'Jurukai Logs',
                    type: ChannelType.GuildCategory,
                    permissionOverwrites: categoryOverwrites,
                    reason: 'Jurukai server setup'
                });
            } else {
                await logsCategory.permissionOverwrites.set(
                    categoryOverwrites,
                    'Configure Jurukai Logs category'
                );
            }

            // Find existing channels or create them.
            let jailChannel = existing?.jail_channel_id
                ? guild.channels.cache.get(existing.jail_channel_id)
                : null;

            if (
                !jailChannel ||
                jailChannel.type !== ChannelType.GuildText
            ) {
                jailChannel = guild.channels.cache.find(
                    channel =>
                        channel.type === ChannelType.GuildText &&
                        channel.name.toLowerCase() === 'jail'
                );
            }

            let logsChannel = existing?.logs_channel_id
                ? guild.channels.cache.get(existing.logs_channel_id)
                : null;

            if (
                !logsChannel ||
                logsChannel.type !== ChannelType.GuildText
            ) {
                logsChannel = guild.channels.cache.find(
                    channel =>
                        channel.type === ChannelType.GuildText &&
                        channel.name.toLowerCase() === 'logs'
                );
            }

            // Create missing channels inside the category.
            if (!jailChannel) {
                jailChannel = await guild.channels.create({
                    name: 'jail',
                    type: ChannelType.GuildText,
                    parent: logsCategory.id,
                    reason: 'Jurukai server setup'
                });
            }

            if (!logsChannel) {
                logsChannel = await guild.channels.create({
                    name: 'logs',
                    type: ChannelType.GuildText,
                    parent: logsCategory.id,
                    reason: 'Jurukai server setup'
                });
            }

            // Move existing channels into Jurukai Logs.
            if (jailChannel.parentId !== logsCategory.id) {
                await jailChannel.setParent(logsCategory.id, {
                    lockPermissions: false,
                    reason: 'Move jail channel into Jurukai Logs'
                });
            }

            if (logsChannel.parentId !== logsCategory.id) {
                await logsChannel.setParent(logsCategory.id, {
                    lockPermissions: false,
                    reason: 'Move logs channel into Jurukai Logs'
                });
            }

            // Configure the jail channel.
            await jailChannel.permissionOverwrites.set([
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
                },
                ...staffRoles.map(overwrite => ({
                    ...overwrite,
                    allow: [
                        PermissionFlagsBits.ViewChannel,
                        PermissionFlagsBits.SendMessages,
                        PermissionFlagsBits.ReadMessageHistory
                    ]
                }))
            ], 'Configure Jurukai jail channel');

            // Configure the private logs channel.
            await logsChannel.permissionOverwrites.set([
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
            ], 'Configure Jurukai logs channel');

            // Hide all other channels from the Jailed role.
            for (const channel of guild.channels.cache.values()) {
                if (
                    channel.id === logsCategory.id ||
                    channel.id === jailChannel.id ||
                    channel.id === logsChannel.id
                ) {
                    continue;
                }

                await channel.permissionOverwrites.edit(
                    jailRole.id,
                    {
                        ViewChannel: false
                    },
                    {
                        reason: 'Configure Jurukai jail restrictions'
                    }
                );
            }

            // Save the setup IDs.
            await saveServerSetup(guild.id, {
                jailRoleId: jailRole.id,
                jailChannelId: jailChannel.id,
                logsChannelId: logsChannel.id
            });

            return loadingMessage.edit({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.success)
                        .setDescription(
                            `${EMOJIS.success} **Jurukai setup completed successfully.**`
                        )
                        .addFields(
                            {
                                name: 'Category',
                                value: `${logsCategory}`,
                                inline: false
                            },
                            {
                                name: 'Jail Role',
                                value: `${jailRole}`,
                                inline: true
                            },
                            {
                                name: 'Jail Channel',
                                value: `${jailChannel}`,
                                inline: true
                            },
                            {
                                name: 'Logs Channel',
                                value: `${logsChannel}`,
                                inline: true
                            }
                        )
                ]
            });

        } catch (error) {
            console.error('[JURUKAI SETUP] Error:', error);

            return showError(
                'Setup could not be completed. Check Jurukai’s role hierarchy and channel permissions, then try again.'
            );
        }
    }
};
