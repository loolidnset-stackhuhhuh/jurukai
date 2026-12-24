
import {
    Events,
    EmbedBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    ActionRowBuilder
} from 'discord.js';

import {
    getOwnedVoiceMasterRoom,
    claimVoiceMasterRoom,
    transferVoiceMasterRoom
} from '../services/voicemasterService.js';

const COLORS = {
    info: 0x303030,
    success: 0x57F287,
    warning: 0xFEE75C,
    error: 0xED4245
};

const EMOJIS = {
    approve: '<:approve:1562121487165558947>',
    warning: '<:warning:1562130172004540439>',
    deny: '<:deny:1562121610813513871>'
};

const VOICE_REGIONS = [
    'auto',
    'brazil',
    'hongkong',
    'india',
    'japan',
    'rotterdam',
    'singapore',
    'southafrica',
    'sydney',
    'us-central',
    'us-east',
    'us-south',
    'us-west'
];

function createEmbed(color, description) {
    return new EmbedBuilder()
        .setColor(color)
        .setDescription(description);
}

function response(interaction, color, description) {
    return interaction.reply({
        embeds: [createEmbed(color, description)],
        ephemeral: true
    });
}

function createModal(customId, title, label, placeholder) {
    const modal = new ModalBuilder()
        .setCustomId(customId)
        .setTitle(title);

    const input = new TextInputBuilder()
        .setCustomId('value')
        .setLabel(label)
        .setPlaceholder(placeholder)
        .setStyle(TextInputStyle.Short)
        .setRequired(true)
        .setMaxLength(100);

    modal.addComponents(
        new ActionRowBuilder().addComponents(input)
    );

    return modal;
}

function getUserId(value) {
    return value.replace(/[<@!>]/g, '').trim();
}

function getMaximumBitrate(guild) {
    if (Number.isFinite(guild.maximumBitrate)) {
        return guild.maximumBitrate;
    }

    const tier = String(guild.premiumTier).toLowerCase();

    if (tier.includes('tier_3') || tier === '3') return 384000;
    if (tier.includes('tier_2') || tier === '2') return 256000;
    if (tier.includes('tier_1') || tier === '1') return 128000;

    return 96000;
}

async function getRoomOwner(interaction) {
    const result = await getOwnedVoiceMasterRoom(interaction.member);

    if (result.error) {
        await response(
            interaction,
            COLORS.warning,
            `${EMOJIS.warning} ${result.error}`
        );
        return null;
    }

    return result;
}

async function fetchTarget(interaction, value) {
    const userId = getUserId(value);

    if (!/^\d{17,20}$/.test(userId)) {
        await response(
            interaction,
            COLORS.warning,
            `${EMOJIS.warning} Enter a valid Discord member ID or mention.`
        );
        return null;
    }

    if (userId === interaction.user.id) {
        await response(
            interaction,
            COLORS.warning,
            `${EMOJIS.warning} You cannot use this action on yourself.`
        );
        return null;
    }

    const target = await interaction.guild.members
        .fetch(userId)
        .catch(() => null);

    if (!target) {
        await response(
            interaction,
            COLORS.warning,
            `${EMOJIS.warning} That member could not be found in this server.`
        );
        return null;
    }

    return target;
}

export default {
    name: Events.InteractionCreate,

    async execute(interaction) {
        if (!interaction.guild || !interaction.member) return;

        try {
            // VOICEMASTER BUTTONS
            if (interaction.isButton()) {
                const { customId } = interaction;

                if (!customId.startsWith('vm_')) return;

                if (customId === 'vm_claim') {
                    const result = await claimVoiceMasterRoom(interaction.member);

                    if (result.error) {
                        return response(
                            interaction,
                            COLORS.warning,
                            `${EMOJIS.warning} ${result.error}`
                        );
                    }

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} You are now the owner of this voice channel.`
                    );
                }

                const modalOptions = {
                    vm_permit: [
                        'vm_modal_permit',
                        'Permit a Member',
                        'Member ID or mention',
                        'Enter the member ID'
                    ],
                    vm_disconnect: [
                        'vm_modal_disconnect',
                        'Disconnect a Member',
                        'Member ID or mention',
                        'Enter the member ID'
                    ],
                    vm_ban: [
                        'vm_modal_ban',
                        'Ban a Member from Your Room',
                        'Member ID or mention',
                        'Enter the member ID'
                    ],
                    vm_transfer: [
                        'vm_modal_transfer',
                        'Transfer Room Ownership',
                        "New owner's ID or mention",
                        'Enter the member ID'
                    ],
                    vm_rename: [
                        'vm_modal_rename',
                        'Rename Your Room',
                        'New channel name',
                        'Enter the new room name'
                    ],
                    vm_limit: [
                        'vm_modal_limit',
                        'Set Your Room Limit',
                        'User limit (0–99)',
                        'Enter 0 for unlimited'
                    ],
                    vm_bitrate: [
                        'vm_modal_bitrate',
                        'Set Room Bitrate',
                        'Bitrate in kbps',
                        'Enter a bitrate, such as 64'
                    ],
                    vm_region: [
                        'vm_modal_region',
                        'Set Room Region',
                        'Region or auto',
                        'Example: us-east or auto'
                    ],
                    vm_unban: [
                        'vm_modal_unban',
                        'Unban a Member',
                        'Member ID or mention',
                        'Enter the member ID'
                    ],
                    vm_allow: [
                        'vm_modal_allow',
                        'Allow a Member',
                        'Member ID or mention',
                        'Enter the member ID'
                    ],
                    vm_deny: [
                        'vm_modal_deny',
                        'Deny a Member',
                        'Member ID or mention',
                        'Enter the member ID'
                    ],
                    vm_revoke: [
                        'vm_modal_revoke',
                        'Remove Member Access',
                        'Member ID or mention',
                        'Enter the member ID'
                    ]
                };

                if (modalOptions[customId]) {
                    const [id, title, label, placeholder] = modalOptions[customId];

                    const result = await getRoomOwner(interaction);
                    if (!result) return;

                    return interaction.showModal(
                        createModal(id, title, label, placeholder)
                    );
                }

                const result = await getRoomOwner(interaction);
                if (!result) return;

                const { channel } = result;
                const everyone = interaction.guild.roles.everyone;

                if (customId === 'vm_lock') {
                    await channel.permissionOverwrites.edit(everyone, {
                        Connect: false
                    });

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} Your voice channel has been locked.`
                    );
                }

                if (customId === 'vm_unlock') {
                    await channel.permissionOverwrites.edit(everyone, {
                        Connect: true
                    });

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} Your voice channel has been unlocked.`
                    );
                }

                if (customId === 'vm_hide') {
                    await channel.permissionOverwrites.edit(everyone, {
                        ViewChannel: false
                    });

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} Your room is now hidden from other members.`
                    );
                }

                if (customId === 'vm_unhide') {
                    await channel.permissionOverwrites.edit(everyone, {
                        ViewChannel: true
                    });

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} Your room is visible again.`
                    );
                }

                if (customId === 'vm_chat') {
                    const overwrite = channel.permissionOverwrites.cache.get(everyone.id);
                    const chatIsAllowed = overwrite?.allow.has('SendMessages') ?? true;

                    await channel.permissionOverwrites.edit(everyone, {
                        SendMessages: !chatIsAllowed
                    });

                    return response(
                        interaction,
                        COLORS.success,
                        chatIsAllowed
                            ? `${EMOJIS.approve} Room text chat has been disabled for everyone else.`
                            : `${EMOJIS.approve} Room text chat has been enabled.`
                    );
                }

                if (customId === 'vm_information') {
                    const embed = new EmbedBuilder()
                        .setColor(COLORS.info)
                        .setTitle('Voice Channel Information')
                        .addFields(
                            { name: 'Channel', value: `${channel}`, inline: true },
                            { name: 'Owner', value: `<@${result.room.owner_id}>`, inline: true },
                            { name: 'Members', value: String(channel.members.size), inline: true },
                            {
                                name: 'User Limit',
                                value: channel.userLimit
                                    ? String(channel.userLimit)
                                    : 'Unlimited',
                                inline: true
                            },
                            {
                                name: 'Bitrate',
                                value: `${Math.round(channel.bitrate / 1000)} kbps`,
                                inline: true
                            },
                            {
                                name: 'Region',
                                value: channel.rtcRegion || 'Automatic',
                                inline: true
                            }
                        );

                    return interaction.reply({
                        embeds: [embed],
                        ephemeral: true
                    });
                }

                return response(
                    interaction,
                    COLORS.warning,
                    `${EMOJIS.warning} Unknown VoiceMaster control.`
                );
            }

            // VOICEMASTER MODALS
            if (interaction.isModalSubmit()) {
                const { customId } = interaction;

                if (!customId.startsWith('vm_modal_')) return;

                const result = await getRoomOwner(interaction);
                if (!result) return;

                const { channel } = result;
                const value = interaction.fields
                    .getTextInputValue('value')
                    .trim();

                if (customId === 'vm_modal_rename') {
                    if (value.length < 2 || value.length > 100) {
                        return response(
                            interaction,
                            COLORS.warning,
                            `${EMOJIS.warning} Channel names must be between 2 and 100 characters.`
                        );
                    }

                    await channel.setName(value);

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} Your voice channel has been renamed to **${value}**.`
                    );
                }

                if (customId === 'vm_modal_limit') {
                    const limit = Number(value);

                    if (!Number.isInteger(limit) || limit < 0 || limit > 99) {
                        return response(
                            interaction,
                            COLORS.warning,
                            `${EMOJIS.warning} Enter a whole number between **0 and 99**.`
                        );
                    }

                    await channel.setUserLimit(limit);

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} Your room limit is now **${limit === 0 ? 'Unlimited' : limit}**.`
                    );
                }

                if (customId === 'vm_modal_bitrate') {
                    const bitrate = Number(value);
                    const maximum = getMaximumBitrate(interaction.guild) / 1000;

                    if (!Number.isInteger(bitrate) || bitrate < 8 || bitrate > maximum) {
                        return response(
                            interaction,
                            COLORS.warning,
                            `${EMOJIS.warning} Enter a whole number between **8 and ${maximum} kbps** for this server.`
                        );
                    }

                    await channel.setBitrate(bitrate * 1000);

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} Your room bitrate is now **${bitrate} kbps**.`
                    );
                }

                if (customId === 'vm_modal_region') {
                    const region = value.toLowerCase();

                    if (!VOICE_REGIONS.includes(region)) {
                        return response(
                            interaction,
                            COLORS.warning,
                            `${EMOJIS.warning} That region is not supported. Use **auto** or a listed Discord voice region such as **us-east**, **us-west**, **singapore**, or **sydney**.`
                        );
                    }

                    await channel.setRTCRegion(
                        region === 'auto' ? null : region
                    );

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} Your room region is now **${region === 'auto' ? 'Automatic' : region}**.`
                    );
                }

                const target = await fetchTarget(interaction, value);
                if (!target) return;

                if (customId === 'vm_modal_permit' || customId === 'vm_modal_allow') {
                    await channel.permissionOverwrites.edit(target.id, {
                        ViewChannel: true,
                        Connect: true
                    });

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} ${target} can now view and join your voice channel.`
                    );
                }

                if (customId === 'vm_modal_deny' || customId === 'vm_modal_ban') {
                    await channel.permissionOverwrites.edit(target.id, {
                        ViewChannel: false,
                        Connect: false
                    });

                    if (target.voice.channelId === channel.id) {
                        await target.voice.disconnect(
                            'Removed from VoiceMaster room'
                        ).catch(() => {});
                    }

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} ${target} has been denied access to your voice channel.`
                    );
                }

                if (customId === 'vm_modal_unban' || customId === 'vm_modal_revoke') {
                    await channel.permissionOverwrites.delete(target.id).catch(() => {});

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} ${target}'s individual room permission has been removed.`
                    );
                }

                if (customId === 'vm_modal_disconnect') {
                    if (target.voice.channelId !== channel.id) {
                        return response(
                            interaction,
                            COLORS.warning,
                            `${EMOJIS.warning} That member is not in your voice channel.`
                        );
                    }

                    await target.voice.disconnect(
                        'Disconnected by VoiceMaster room owner'
                    );

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} ${target} has been disconnected.`
                    );
                }

                if (customId === 'vm_modal_transfer') {
                    const transfer = await transferVoiceMasterRoom(
                        channel,
                        interaction.user.id,
                        target.id
                    );

                    if (transfer.error) {
                        return response(
                            interaction,
                            COLORS.warning,
                            `${EMOJIS.warning} ${transfer.error}`
                        );
                    }

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} Room ownership has been transferred to ${target}.`
                    );
                }
            }
        } catch (error) {
            console.error('[JURUKAI VOICEMASTER] Interaction failed:', error);

            const errorResponse = {
                embeds: [
                    createEmbed(
                        COLORS.error,
                        `${EMOJIS.deny} Something went wrong while using this VoiceMaster control.`
                    )
                ],
                ephemeral: true
            };

            if (interaction.replied || interaction.deferred) {
                return interaction.followUp(errorResponse).catch(() => {});
            }

            if (interaction.isRepliable()) {
                return interaction.reply(errorResponse).catch(() => {});
            }
        }
    }
};
