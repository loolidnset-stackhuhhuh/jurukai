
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

export default {
    name: 'warn',
    aliases: [],
    cooldown: 3,
    requiredPermission: PermissionFlagsBits.ModerateMembers,

    async execute(client, message, args) {
        const guild = message.guild;

        const targetId = message.mentions.users.first()?.id ||
            (args[0] && /^\d{17,20}$/.test(args[0]) ? args[0] : null);

        if (!targetId) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} Usage: \`,warn @user [reason]\``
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
                        `${EMOJIS.warning} That user is not a member of this server.`
                    )
                ]
            });
        }

        if (target.id === message.author.id) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You cannot warn yourself.`
                    )
                ]
            });
        }

        if (target.id === guild.ownerId) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You cannot warn the server owner.`
                    )
                ]
            });
        }

        if (
            message.author.id !== guild.ownerId &&
            message.member.roles.highest.comparePositionTo(target.roles.highest) <= 0
        ) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You cannot warn someone with an equal or higher role.`
                    )
                ]
            });
        }

        const reason = args.slice(1).join(' ') || 'No reason provided';

        const dmEmbed = new EmbedBuilder()
            .setColor(COLORS.warning)
            .setTitle('Warning')
            .setDescription(`You have received a warning in **${guild.name}**.`)
            .setThumbnail(guild.iconURL({ size: 256 }) || null)
            .addFields(
                {
                    name: 'Moderator',
                    value: message.author.tag,
                    inline: false
                },
                {
                    name: 'Reason',
                    value: reason,
                    inline: false
                }
            )
            .setFooter({
                text: 'If you would like to dispute this warning, contact a staff member.'
            })
            .setTimestamp();

        let dmSent = true;

        try {
            await target.user.send({ embeds: [dmEmbed] });
        } catch {
            dmSent = false;
        }

        const description =
            `${EMOJIS.approve} **${target.user.tag}** has been warned.\n` +
            `**Reason:** ${reason}` +
            (dmSent
                ? ''
                : `\n\n${EMOJIS.warning} I could not deliver the warning DM.`);

        return message.channel.send({
            embeds: [
                responseEmbed(COLORS.success, description)
            ]
        });
    }
};
