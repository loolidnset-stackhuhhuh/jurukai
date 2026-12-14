
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';

const COLORS = {
    warning: 0xFEE75C,
    error: 0xED4245,
    success: 0x57F287
};

const EMOJIS = {
    warning: '<:warning:1562130172004540439>',
    deny: '<:deny:1562121610813513871>',
    approve: '<:approve:1562121487165558947>'
};

function responseEmbed(color, description) {
    return new EmbedBuilder()
        .setColor(color)
        .setDescription(description);
}

function getTargetId(input) {
    if (!input) return null;

    const mention = input.match(/^<@!?(\d{17,20})>$/);
    if (mention) return mention[1];

    return /^\d{17,20}$/.test(input) ? input : null;
}

export default {
    name: 'untime',
    aliases: ['uto'],
    cooldown: 3,
    requiredPermission: PermissionFlagsBits.ModerateMembers,
    description: 'Remove a member timeout.',
    usage: ',untime @user',

    async execute(client, message, args) {
        const guild = message.guild;

        if (!guild || !message.member) return;

        if (!args[0]) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} Please mention a user or provide their ID.`
                    )
                ]
            });
        }

        const targetId = getTargetId(args[0]);

        if (!targetId) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} Invalid user. Mention a member or provide their ID.`
                    )
                ]
            });
        }

        if (
            message.author.id !== guild.ownerId &&
            !message.member.permissions.has(PermissionFlagsBits.ModerateMembers)
        ) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You need the \`Moderate Members\` permission.`
                    )
                ]
            });
        }

        const target = await guild.members.fetch(targetId).catch(() => null);

        if (!target) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} I couldn't find that member in this server.`
                    )
                ]
            });
        }

        if (target.id === message.author.id) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You cannot remove your own timeout.`
                    )
                ]
            });
        }

        if (target.id === guild.ownerId || target.id === client.user.id) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You cannot remove this timeout.`
                    )
                ]
            });
        }

        const botMember = guild.members.me;

        if (
            !botMember ||
            !botMember.permissions.has(PermissionFlagsBits.ModerateMembers)
        ) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} I need the \`Moderate Members\` permission.`
                    )
                ]
            });
        }

        if (
            target.roles.highest.comparePositionTo(botMember.roles.highest) >= 0
        ) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} I cannot moderate someone with an equal or higher role than mine.`
                    )
                ]
            });
        }

        if (
            message.author.id !== guild.ownerId &&
            target.roles.highest.comparePositionTo(message.member.roles.highest) >= 0
        ) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You cannot moderate someone with an equal or higher role.`
                    )
                ]
            });
        }

        if (!target.isCommunicationDisabled()) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} That user is not currently timed out.`
                    )
                ]
            });
        }

        try {
            await target.timeout(
                null,
                `Timeout removed by ${message.author.tag}`
            );
        } catch (error) {
            console.error('[JURUKAI UNTIME] Error:', error);

            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.error,
                        `${EMOJIS.deny} The timeout could not be removed. Check my permissions and try again.`
                    )
                ]
            });
        }

        const dmEmbed = new EmbedBuilder()
            .setColor(COLORS.success)
            .setTitle('Your timeout has been removed')
            .setDescription(
                `Your timeout in **${guild.name}** has been removed.`
            )
            .addFields({
                name: 'Moderator',
                value: message.author.tag
            })
            .setTimestamp();

        if (guild.iconURL()) {
            dmEmbed.setThumbnail(guild.iconURL({ size: 256 }));
        }

        try {
            await target.send({ embeds: [dmEmbed] });
        } catch {
            console.warn(`[UNTIME] Could not DM ${target.user.tag}.`);
        }

        return message.channel.send({
            embeds: [
                responseEmbed(
                    COLORS.success,
                    `${EMOJIS.approve} ${target}: timeout has been removed.`
                )
            ]
        });
    }
};
