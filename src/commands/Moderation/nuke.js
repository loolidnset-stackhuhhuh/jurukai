
import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    PermissionFlagsBits
} from 'discord.js';

const COLOR = 0xFEE75C;
const WARNING = '<:warning:1562130172004540439>';

function makeEmbed(description) {
    return new EmbedBuilder()
        .setColor(0xFEE75C)
        .setDescription(description);
}

export default {
    name: 'nuke',
    aliases: [],
    cooldown: 10,
    requiredPermission: PermissionFlagsBits.ManageChannels,

    async execute(client, message) {
        const channel = message.channel;
        const botMember = message.guild.members.me;

        if (
            typeof channel.clone !== 'function' ||
            typeof channel.delete !== 'function' ||
            channel.isThread?.()
        ) return;

        if (!botMember?.permissionsIn(channel).has([
            PermissionFlagsBits.ManageChannels,
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages
        ])) {
            return message.reply({
                embeds: [
                    makeEmbed(
                        `${WARNING} I need **Manage Channels**, **View Channel**, and **Send Messages** permissions.`
                    )
                ],
                allowedMentions: { repliedUser: false }
            });
        }

        const approveId = `nuke_approve_${message.id}`;
        const declineId = `nuke_decline_${message.id}`;

        const buttons = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(approveId)
                .setLabel('Approve')
                .setStyle(ButtonStyle.Success),

            new ButtonBuilder()
                .setCustomId(declineId)
                .setLabel('Decline')
                .setStyle(ButtonStyle.Danger)
        );

        const confirmation = await channel.send({
            embeds: [
                makeEmbed(
                    `${WARNING} ${message.author}: Are you sure that you want to nuke <#${channel.id}>?`
                )
            ],
            components: [buttons],
            allowedMentions: {
                users: [message.author.id]
            }
        });

        const collector = confirmation.createMessageComponentCollector({
            time: 60_000
        });

        collector.on('collect', async interaction => {
            if (interaction.user.id !== message.author.id) {
                return interaction.reply({
                    content: 'Only the person who started this nuke can use these buttons.',
                    ephemeral: true
                });
            }

            if (interaction.customId === declineId) {
                collector.stop('declined');

                return interaction.update({
                    embeds: [makeEmbed('Nuke cancelled.')],
                    components: []
                });
            }

            if (interaction.customId !== approveId) return;

            collector.stop('approved');

            await interaction.deferUpdate();

            let recreatedChannel;
            let originalDeleted = false;

            try {
                recreatedChannel = await channel.clone({
                    name: channel.name
                });

                await channel.delete();
                originalDeleted = true;

                await recreatedChannel.send('first');

            } catch (error) {
                console.error('[JURUKAI NUKE] Error:', error);

                if (recreatedChannel && !originalDeleted) {
                    await recreatedChannel.delete().catch(() => {});
                }
            }
        });

        collector.on('end', async (_collected, reason) => {
            if (reason === 'approved' || reason === 'declined') return;

            await confirmation.edit({
                embeds: [makeEmbed('Nuke confirmation expired.')],
                components: []
            }).catch(() => {});
        });
    }
};
