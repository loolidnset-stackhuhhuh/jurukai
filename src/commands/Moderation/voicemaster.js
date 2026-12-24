
import {
    ChannelType,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    PermissionFlagsBits
} from 'discord.js';

import {
    getVoiceMasterSettings,
    saveVoiceMasterSettings,
    deleteVoiceMasterSettings,
    getGuildVoiceMasterRooms,
    deleteVoiceMasterRoom
} from '../../database/voicemaster.js';

const COLORS = {
    info: 0x303030,
    success: 0x57F287,
    warning: 0xFEE75C,
    error: 0xED4245
};

const EMOJIS = {
    warning: '<:warning:1562130172004540439>',
    approve: '<:approve:1562121487165558947>',
    deny: '<:deny:1562121610813513871>'
};

function createEmbed(color, description) {
    return new EmbedBuilder()
        .setColor(color)
        .setDescription(description);
}

function createInterfaceEmbed(guild) {
    const embed = new EmbedBuilder()
        .setColor(COLORS.info)
        .setAuthor({
            name: 'VoiceMaster Interface',
            iconURL: guild.iconURL({ size: 256 }) || undefined
        })
        .setDescription(
            'Use the buttons below to control your voice channel.'
        )
        .addFields({
            name: 'Button Usage',
            value: [
                '**Lock** — Prevent members from joining.',
                '**Unlock** — Allow members to join.',
                '**Permit** — Allow a specific member to join.',
                '**Disconnect** — Disconnect a member.',
                '**Ban** — Block a member from your room.',
                '**Claim** — Claim an unowned room.',
                '**Transfer** — Transfer room ownership.',
                '**Rename** — Change your room name.',
                '**Limit** — Set your room user limit.',
                '**Information** — View room information.'
            ].join('\n')
        });

    return embed;
}

function createInterfaceButtons() {
    const rowOne = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('vm_lock')
            .setLabel('Lock')
            .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
            .setCustomId('vm_unlock')
            .setLabel('Unlock')
            .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
            .setCustomId('vm_permit')
            .setLabel('Permit')
            .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
            .setCustomId('vm_disconnect')
            .setLabel('Disconnect')
            .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
            .setCustomId('vm_ban')
            .setLabel('Ban')
            .setStyle(ButtonStyle.Secondary)
    );

    const rowTwo = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('vm_claim')
            .setLabel('Claim')
            .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
            .setCustomId('vm_transfer')
            .setLabel('Transfer')
            .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
            .setCustomId('vm_rename')
            .setLabel('Rename')
            .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
            .setCustomId('vm_limit')
            .setLabel('Limit')
            .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
            .setCustomId('vm_information')
            .setLabel('Information')
            .setStyle(ButtonStyle.Secondary)
    );

    return [rowOne, rowTwo];
}

export default {
    name: 'vm',
    aliases: ['voicemaster'],
    cooldown: 3,
    handlesPermissions: true,
    description: 'Manage the Jurukai VoiceMaster system.',

    async execute(client, message, args) {
        const guild = message.guild;
        const subcommand = args[0]?.toLowerCase();

        if (!message.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
            return message.channel.send({
                embeds: [
                    createEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You need **Manage Server** to use this command.`
                    )
                ]
            });
        }

        // ,vm command catalog
        if (!subcommand || subcommand === 'help') {
            return message.channel.send({
                embeds: [
                    createEmbed(
                        COLORS.info,
                        [
                            '**Jurukai VoiceMaster**',
                            '',
                            '` ,vm setup ` — Set up VoiceMaster.',
                            '` ,vm disable ` — Disable VoiceMaster.',
                            '` ,vm info ` — View VoiceMaster configuration.',
                            '` ,vm help ` — View this command catalog.',
                            '',
                            '**Aliases:** `,voicemaster`'
                        ].join('\n').replaceAll('` ,', '`,')
                    )
                ]
            });
        }

        // ,vm setup
        if (subcommand === 'setup') {
            const existing = await getVoiceMasterSettings(guild.id);

            if (existing) {
                return message.channel.send({
                    embeds: [
                        createEmbed(
                            COLORS.warning,
                            `${EMOJIS.warning} VoiceMaster is already configured. Use \`,vm info\` to view its configuration.`
                        )
                    ]
                });
            }

            let category;

            try {
                category = await guild.channels.create({
                    name: 'Jurukai Voicemaster',
                    type: ChannelType.GuildCategory,
                    reason: 'Jurukai VoiceMaster setup'
                });

                const interfaceChannel = await guild.channels.create({
                    name: 'interface',
                    type: ChannelType.GuildText,
                    parent: category.id,
                    permissionOverwrites: [
                        {
                            id: guild.roles.everyone.id,
                            allow: [
                                PermissionFlagsBits.ViewChannel,
                                PermissionFlagsBits.ReadMessageHistory
                            ],
                            deny: [
                                PermissionFlagsBits.SendMessages
                            ]
                        },
                        {
                            id: client.user.id,
                            allow: [
                                PermissionFlagsBits.ViewChannel,
                                PermissionFlagsBits.SendMessages,
                                PermissionFlagsBits.EmbedLinks,
                                PermissionFlagsBits.ReadMessageHistory
                            ]
                        }
                    ],
                    reason: 'Jurukai VoiceMaster interface'
                });

                const joinChannel = await guild.channels.create({
                    name: 'Join to Create',
                    type: ChannelType.GuildVoice,
                    parent: category.id,
                    permissionOverwrites: [
                        {
                            id: guild.roles.everyone.id,
                            allow: [
                                PermissionFlagsBits.ViewChannel,
                                PermissionFlagsBits.Connect
                            ]
                        }
                    ],
                    reason: 'Jurukai VoiceMaster join channel'
                });

                await interfaceChannel.send({
                    embeds: [createInterfaceEmbed(guild)],
                    components: createInterfaceButtons()
                });

                await saveVoiceMasterSettings({
                    guildId: guild.id,
                    categoryId: category.id,
                    interfaceChannelId: interfaceChannel.id,
                    joinChannelId: joinChannel.id
                });

                return message.channel.send({
                    embeds: [
                        createEmbed(
                            COLORS.success,
                            `${EMOJIS.approve} **Jurukai VoiceMaster has been set up!**\n\n` +
                            `**Category:** ${category}\n` +
                            `**Interface:** ${interfaceChannel}\n` +
                            `**Join to Create:** ${joinChannel}`
                        )
                    ]
                });

            } catch (error) {
                console.error('[JURUKAI VOICEMASTER] Setup failed:', error);

                if (category) {
                    await category.delete().catch(() => {});
                }

                return message.channel.send({
                    embeds: [
                        createEmbed(
                            COLORS.error,
                            `${EMOJIS.deny} VoiceMaster setup failed. Check that Jurukai has permission to manage channels.`
                        )
                    ]
                });
            }
        }

        // ,vm info
        if (subcommand === 'info') {
            const settings = await getVoiceMasterSettings(guild.id);

            if (!settings) {
                return message.channel.send({
                    embeds: [
                        createEmbed(
                            COLORS.warning,
                            `${EMOJIS.warning} VoiceMaster is not configured. Use \`,vm setup\`.`
                        )
                    ]
                });
            }

            const category = guild.channels.cache.get(settings.category_id);
            const interfaceChannel = guild.channels.cache.get(settings.interface_channel_id);
            const joinChannel = guild.channels.cache.get(settings.join_channel_id);

            const rooms = await getGuildVoiceMasterRooms(guild.id);

            return message.channel.send({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.info)
                        .setTitle('Jurukai VoiceMaster')
                        .addFields(
                            {
                                name: 'Status',
                                value: 'Enabled',
                                inline: true
                            },
                            {
                                name: 'Temporary Rooms',
                                value: String(rooms.length),
                                inline: true
                            },
                            {
                                name: 'Category',
                                value: category?.name || 'Not found',
                                inline: true
                            },
                            {
                                name: 'Interface',
                                value: interfaceChannel ? `${interfaceChannel}` : 'Not found',
                                inline: true
                            },
                            {
                                name: 'Join to Create',
                                value: joinChannel ? `${joinChannel}` : 'Not found',
                                inline: true
                            }
                        )
                ]
            });
        }

        // ,vm disable
        if (subcommand === 'disable') {
            const settings = await getVoiceMasterSettings(guild.id);

            if (!settings) {
                return message.channel.send({
                    embeds: [
                        createEmbed(
                            COLORS.warning,
                            `${EMOJIS.warning} VoiceMaster is not currently enabled.`
                        )
                    ]
                });
            }

            try {
                const rooms = await getGuildVoiceMasterRooms(guild.id);

                for (const room of rooms) {
                    const channel = guild.channels.cache.get(room.channel_id);

                    if (channel) {
                        await channel.delete('Jurukai VoiceMaster disabled').catch(() => {});
                    }

                    await deleteVoiceMasterRoom(room.channel_id);
                }

                const category = guild.channels.cache.get(settings.category_id);

                if (category) {
                    await category.delete('Jurukai VoiceMaster disabled');
                }

                await deleteVoiceMasterSettings(guild.id);

                return message.channel.send({
                    embeds: [
                        createEmbed(
                            COLORS.success,
                            `${EMOJIS.approve} Jurukai VoiceMaster has been disabled and its managed channels have been removed.`
                        )
                    ]
                });

            } catch (error) {
                console.error('[JURUKAI VOICEMASTER] Disable failed:', error);

                return message.channel.send({
                    embeds: [
                        createEmbed(
                            COLORS.error,
                            `${EMOJIS.deny} VoiceMaster could not be completely disabled. Check the bot's channel permissions.`
                        )
                    ]
                });
            }
        }

        return message.channel.send({
            embeds: [
                createEmbed(
                    COLORS.warning,
                    `${EMOJIS.warning} Unknown subcommand. Use \`,vm help\`.`
                )
            ]
        });
    }
};
