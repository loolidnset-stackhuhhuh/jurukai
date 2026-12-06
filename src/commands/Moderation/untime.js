
import {
    EmbedBuilder,
    PermissionsBitField
} from 'discord.js';

const COLORS = {
    success: 0x57F287,
    warning: 0xFEE75C,
    deny: 0xED4245
};

export default {
    name: 'untime',
    aliases: ['uto'],
    description: 'Removes a member timeout.',
    usage: ',untime @user',
    handlesPermissions: true,

    async execute(client, message, args) {
        const guild = message.guild;
        if (!guild) return;

        const isOwner = message.author.id === guild.ownerId;

        if (
            !isOwner &&
            !message.member.permissions.has(
                PermissionsBitField.Flags.ModerateMembers
            )
        ) {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.deny)
                        .setDescription(
                            `<:warning:1562130172004540439> @${message.author.username}: You're **missing** the permission: \`ModerateMembers\``
                        )
                ]
            });
        }

        const targetId =
            message.mentions.users.first()?.id ||
            args[0]?.replace(/[<@!>]/g, '');

        if (!targetId || !/^\d{17,20}$/.test(targetId)) {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.warning)
                        .setDescription(
                            '<:warning:1562130172004540439> Please mention a member or provide their user ID.'
                        )
                ]
            });
        }

        let target;

        try {
            target = await guild.members.fetch(targetId);
        } catch {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.deny)
                        .setDescription(
                            '<:deny:1562121610813513871> I couldn’t find that server member.'
                        )
                ]
            });
        }

        if (
            target.id === guild.ownerId ||
            target.id === client.user.id ||
            target.id === message.author.id
        ) {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.deny)
                        .setDescription(
                            '<:deny:1562121610813513871> You cannot remove the timeout from that member.'
                        )
                ]
            });
        }

        const botMember = guild.members.me;

        if (!botMember.permissions.has(
            PermissionsBitField.Flags.ModerateMembers
        )) {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.deny)
                        .setDescription(
                            '<:deny:1562121610813513871> I need the **Moderate Members** permission to do this.'
                        )
                ]
            });
        }

        if (
            target.roles.highest.position >=
            botMember.roles.highest.position
        ) {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.deny)
                        .setDescription(
                            '<:deny:1562121610813513871> I cannot moderate someone whose highest role is equal to or higher than mine.'
                        )
                ]
            });
        }

        if (
            !isOwner &&
            target.roles.highest.position >=
            message.member.roles.highest.position
        ) {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.deny)
                        .setDescription(
                            '<:deny:1562121610813513871> You cannot moderate someone whose highest role is equal to or higher than yours.'
                        )
                ]
            });
        }

        if (!target.communicationDisabledUntilTimestamp) {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.warning)
                        .setDescription(
                            `<:warning:1562130172004540439> ${target} is not currently timed out.`
                        )
                ]
            });
        }

        try {
            await target.timeout(
                null,
                `Timeout removed by ${message.author.tag}`
            );

            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.success)
                        .setDescription(
                            `<:approve:1562121487165558947> ${target}'s timeout has been **removed**.`
                        )
                ]
            });
        } catch (error) {
            console.error('[UNTIME] Command error:', error);

            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.deny)
                        .setDescription(
                            '<:deny:1562121610813513871> I couldn’t remove that member’s timeout. Check my permissions and role hierarchy.'
                        )
                ]
            });
        }
    }
};
