
import {
    Events,
    EmbedBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    ActionRowBuilder,
    PermissionFlagsBits
} from 'discord.js';

import {
    getOwnedVoiceMasterRoom,
    claimVoiceMasterRoom
} from '../services/voicemasterService.js';

import {
    updateVoiceMasterRoomOwner
} from '../database/voicemaster.js';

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

function createModal(customId, title, label, placeholder, inputId = 'value') {
    const modal = new ModalBuilder()
        .setCustomId(customId)
        .setTitle(title);

    const input = new TextInputBuilder()
        .setCustomId(inputId)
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

export default {
    name: Events.InteractionCreate,

    async execute(interaction) {
        if (!interaction.guild || !interaction.member) return;

        try {
            // BUTTON INTERACTIONS
            if (interaction.isButton()) {
                const { customId } = interaction;

                if (!customId.startsWith('vm_')) return;

                // Claim an unowned room.
                if (customId === 'vm_claim') {
                    const result = await claimVoiceMasterRoom(
                        interaction.member
                    );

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

                const result = await getRoomOwner(interaction);

                if (!result) return;

                const { channel, room } = result;

                // Lock.
                if (customId === 'vm_lock') {
                    await channel.permissionOverwrites.edit(
                        interaction.guild.roles.everyone,
                        { Connect: false }
                    );

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} Your voice channel has been locked.`
                    );
                }

                // Unlock.
                if (customId === 'vm_unlock') {
                    await channel.permissionOverwrites.edit(
                        interaction.guild.roles.everyone,
                        { Connect: true }
                    );

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} Your voice channel has been unlocked.`
                    );
                }

                // Information.
                if (customId === 'vm_information') {
                    const embed = new EmbedBuilder()
                        .setColor(COLORS.info)
                        .setTitle('Voice Channel Information')
                        .addFields(
                            {
                                name: 'Channel',
                                value: `${channel}`,
                                inline: true
                            },
                            {
                                name: 'Owner',
                                value: `<@${room.owner_id}>`,
                                inline: true
                            },
                            {
                                name: 'Members',
                                value: String(channel.members.size),
                                inline: true
                            },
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
                            }
                        );

                    return interaction.reply({
                        embeds: [embed],
                        ephemeral: true
                    });
                }

                // Open member input forms.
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
                        'New owner's ID or mention',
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
                    ]
                };

                const options = modalOptions[customId];

                if (options) {
                    const [id, title, label, placeholder] = options;

                    return interaction.showModal(
                        createModal(id, title, label, placeholder)
                    );
                }

                return response(
                    interaction,
                    COLORS.warning,
                    `${EMOJIS.warning} Unknown VoiceMaster control.`
                );
            }

            // MODAL SUBMISSIONS
            if (interaction.isModalSubmit()) {
                const { customId } = interaction;

                if (!customId.startsWith('vm_modal_')) return;

                const result = await getRoomOwner(interaction);

                if (!result) return;

                const { channel, room } = result;
                const value = interaction.fields.getTextInputValue('value').trim();

                // Rename.
                if (customId === 'vm_modal_rename') {
                    if (
                        value.length < 2 ||
                        value.length > 100
                    ) {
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

                // User limit.
                if (customId === 'vm_modal_limit') {
                    const limit = Number(value);

                    if (
                        !Number.isInteger(limit) ||
                        limit < 0 ||
                        limit > 99
                    ) {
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

                const userId = getUserId(value);

                if (!/^\d{17,20}$/.test(userId)) {
                    return response(
                        interaction,
                        COLORS.warning,
                        `${EMOJIS.warning} Enter a valid Discord member ID or mention.`
                    );
                }

                if (userId === interaction.user.id) {
                    return response(
                        interaction,
                        COLORS.warning,
                        `${EMOJIS.warning} You cannot use this action on yourself.`
                    );
                }

                const target = await interaction.guild.members
                    .fetch(userId)
                    .catch(() => null);

                if (!target) {
                    return response(
                        interaction,
                        COLORS.warning,
                        `${EMOJIS.warning} That member could not be found in this server.`
                    );
                }

                // Permit.
                if (customId === 'vm_modal_permit') {
                    await channel.permissionOverwrites.edit(target.id, {
                        ViewChannel: true,
                        Connect: true
                    });

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} ${target} can now join your voice channel.`
                    );
                }

                // Disconnect.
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

                // Ban from room.
                if (customId === 'vm_modal_ban') {
                    await channel.permissionOverwrites.edit(target.id, {
                        ViewChannel: false,
                        Connect: false
                    });

                    if (target.voice.channelId === channel.id) {
                        await target.voice.disconnect(
                            'Banned from VoiceMaster room'
                        ).catch(() => {});
                    }

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} ${target} has been banned from your voice channel.`
                    );
                }

                // Transfer ownership.
                if (customId === 'vm_modal_transfer') {
                    if (target.voice.channelId !== channel.id) {
                        return response(
                            interaction,
                            COLORS.warning,
                            `${EMOJIS.warning} The new owner must be in your voice channel.`
                        );
                    }

                    await updateVoiceMasterRoomOwner(
                        channel.id,
                        target.id
                    );

                    await channel.permissionOverwrites.edit(
                        interaction.user.id,
                        {
                            ManageChannels: false,
                            MoveMembers: false,
                            MuteMembers: false,
                            DeafenMembers: false
                        }
                    );

                    await channel.permissionOverwrites.edit(
                        target.id,
                        {
                            ViewChannel: true,
                            Connect: true,
                            ManageChannels: true,
                            MoveMembers: true,
                            MuteMembers: true,
                            DeafenMembers: true
                        }
                    );

                    return response(
                        interaction,
                        COLORS.success,
                        `${EMOJIS.approve} Room ownership has been transferred to ${target}.`
                    );
                }
            }

        } catch (error) {
            console.error(
                '[JURUKAI VOICEMASTER] Interaction failed:',
                error
            );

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
