
import {
    ChannelType,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    PermissionFlagsBits,
    AttachmentBuilder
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

function buildHelp(client) {
    return new EmbedBuilder()
        .setColor(COLORS.info)
        .setAuthor({
            name: 'Jurukai Help',
            iconURL: client.user.displayAvatarURL({ size: 128 })
        })
        .setTitle('Command: VoiceMaster')
        .addFields({
            name: 'Syntax',
            value: [
                '`,vm setup`',
                '`,vm info`',
                '`,vm config`',
                '`,vm disable`',
                '`,vm reset`'
            ].join('\n')
        })
        .setFooter({ text: 'Jurukai Help' });
}

function createInterfaceEmbed(guild) {
    return new EmbedBuilder()
        .setColor(COLORS.info)
        .setAuthor({
            name: 'VoiceMaster Interface',
            iconURL: guild.iconURL({ size: 256 }) || undefined
        })
        .setThumbnail('attachment://IMG_2862.png')
        .setDescription('Use the buttons below to manage your personal voice channel.')
        .addFields(
            {
                name: 'Room Access',
                value: [
                    '<:zlock_vc:1585681689378693130> **Lock**',
                    '<:zunlock_vc:1585681824494125208> **Unlock**',
                    '<:zadd_vc:1585682386476081262> **Permit**',
                    '⊖ **Deny**',
                    '⊕ **Allow**',
                    '⌫ **Unban / Revoke Access**',
                    '◉ **Hide**',
                    '◎ **Unhide**'
                ].join('\n'),
                inline: true
            },
            {
                name: 'Room Management',
                value: [
                    '<:zdisconnect_vc:1585682789737697431> **Disconnect**',
                    '<:zban_vc:1585682892691083264> **Ban**',
                    '<:zclaim_vc:1585682928615166032> **Claim**',
                    '<:ztransfer_vc:1585682970432512081> **Transfer**',
                    '<:zrename_cc:1585683005807271976> **Rename**',
                    '<:zlimit_vc:1585683037679517817> **Limit**',
                    '⚙ **Bitrate**',
                    '≋ **Region**',
                    '▤ **Room Chat**',
                    '<:zinfo_vc:1585683080692375552> **Information**'
                ].join('\n'),
                inline: true
            }
        )
        .setFooter({ text: 'Only the room owner can use room controls.' });
}

function makeButton(customId, emoji) {
    return new ButtonBuilder()
        .setCustomId(customId)
        .setEmoji(emoji)
        .setStyle(ButtonStyle.Secondary);
}

function createInterfaceButtons() {
    const rowOne = new ActionRowBuilder().addComponents(
        makeButton('vm_lock', '<:zlock_vc:1585681689378693130>'),
        makeButton('vm_unlock', '<:zunlock_vc:1585681824494125208>'),
        makeButton('vm_permit', '<:zadd_vc:1585682386476081262>'),
        makeButton('vm_disconnect', '<:zdisconnect_vc:1585682789737697431>'),
        makeButton('vm_ban', '<:zban_vc:1585682892691083264>')
    );

    const rowTwo = new ActionRowBuilder().addComponents(
        makeButton('vm_claim', '<:zclaim_vc:1585682928615166032>'),
        makeButton('vm_transfer', '<:ztransfer_vc:1585682970432512081>'),
        makeButton('vm_rename', '<:zrename_cc:1585683005807271976>'),
        makeButton('vm_limit', '<:zlimit_vc:1585683037679517817>'),
        makeButton('vm_information', '<:zinfo_vc:1585683080692375552>')
    );

    const rowThree = new ActionRowBuilder().addComponents(
        makeButton('vm_hide', '◉'),
        makeButton('vm_unhide', '◎'),
        makeButton('vm_allow', '⊕'),
        makeButton('vm_deny', '⊖'),
        makeButton('vm_unban', '⌫')
    );

    const rowFour = new ActionRowBuilder().addComponents(
        makeButton('vm_bitrate', '⚙'),
        makeButton('vm_region', '≋'),
        makeButton('vm_chat', '▤'),
        makeButton('vm_revoke', '⊗')
    );

    return [rowOne, rowTwo, rowThree, rowFour];
}

function createConfigEmbed(settings, rooms, guild) {
    const category = guild.channels.cache.get(settings.category_id);
    const interfaceChannel = guild.channels.cache.get(settings.interface_channel_id);
    const joinChannel = guild.channels.cache.get(settings.join_channel_id);

    return new EmbedBuilder()
        .setColor(COLORS.info)
        .setAuthor({
            name: 'Jurukai VoiceMaster',
            iconURL: guild.iconURL({ size: 256 }) || undefined
        })
        .setTitle('Configuration Dashboard')
        .addFields(
            {
                name: 'System Status',
                value: 'Enabled',
                inline: true
            },
            {
                name: 'Active Rooms',
                value: String(rooms.length),
                inline: true
            },
            {
                name: 'Category',
                value: category ? `${category}` : 'Not found',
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
            },
            {
                name: 'Room Controls',
                value: 'Locking, visibility, access, bitrate, region, text chat, ownership, and room limits are managed through the interface.'
            }
        )
        .setFooter({ text: 'Jurukai VoiceMaster Configuration' });
}

export default {
    name: 'vm',
    aliases: ['voicemaster'],
    cooldown: 3,

    async execute(client, message, args) {
        if (!message.guild) return;

        const guild = message.guild;
        const subcommand = args[0]?.toLowerCase();

        if (!subcommand || subcommand === 'help') {
            return message.channel.send({
                embeds: [buildHelp(client)]
            });
        }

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
                                PermissionFlagsBits.ReadMessageHistory,
                                PermissionFlagsBits.AttachFiles
                            ]
                        }
                    ],
                    reason: 'Jurukai VoiceMaster interface'
                });

                const joinChannel = await guild.channels.create({
                    name: 'Join to Create',
                    type: ChannelType.GuildVoice,
                    parent: category.id,
                    reason: 'Jurukai VoiceMaster join channel'
                });

                await interfaceChannel.send({
                    embeds: [createInterfaceEmbed(guild)],
                    components: createInterfaceButtons(),
                    files: [
                        new AttachmentBuilder('./assets/IMG_2862.png')
                    ]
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
                            `${EMOJIS.deny} VoiceMaster setup failed. Check that Jurukai has permission to manage channels and attach files.`
                        )
                    ]
                });
            }
        }

        if (subcommand === 'info' || subcommand === 'config' || subcommand === 'dashboard') {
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

            const rooms = await getGuildVoiceMasterRooms(guild.id);

            return message.channel.send({
                embeds: [
                    createConfigEmbed(settings, rooms, guild)
                ]
            });
        }

        if (subcommand === 'disable' || subcommand === 'reset') {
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
                            `${EMOJIS.approve} Jurukai VoiceMaster has been ${subcommand === 'reset' ? 'reset' : 'disabled'} and its managed channels have been removed.`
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
