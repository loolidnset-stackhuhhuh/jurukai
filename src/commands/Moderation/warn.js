
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';

const WARNING = '<:warning:1562130172004540439>';
const DENY_COLOR = 0xED4245;
const SUCCESS_COLOR = 0x282A2E;

export default {
    name: 'warn',
    aliases: [],
    cooldown: 3,
    requiredPermission: PermissionFlagsBits.ModerateMembers,

    async execute(client, message, args) {
        const guild = message.guild;

        const target =
            message.mentions.members.first() ||
            (args[0] ? await guild.members.fetch(args[0]).catch(() => null) : null);

        if (!target || !args[0]) {
            return message.reply(
                `${WARNING} Usage: \`,warn @user [reason]\``
            );
        }

        if (target.id === message.author.id) {
            return message.reply(`${WARNING} You cannot warn yourself.`);
        }

        if (target.id === guild.ownerId) {
            return message.reply(`${WARNING} You cannot warn the server owner.`);
        }

        if (
            message.author.id !== guild.ownerId &&
            message.member.roles.highest.comparePositionTo(target.roles.highest) <= 0
        ) {
            return message.reply(
                `${WARNING} You cannot warn someone with an equal or higher role.`
            );
        }

        const reason = args.slice(1).join(' ') || 'No reason provided';

        const dmEmbed = new EmbedBuilder()
            .setColor(0xFEE75C)
            .setTitle('Warning')
            .setDescription(`You have received a warning in **${guild.name}**.`)
            .setThumbnail(guild.iconURL({ size: 256 }) || null)
            .addFields(
                { name: 'Moderator', value: message.author.tag, inline: false },
                { name: 'Reason', value: reason, inline: false }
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

        const response = new EmbedBuilder()
            .setColor(SUCCESS_COLOR)
            .setDescription(
                `<:approve:1562121487165558947> **${target.user.tag}** has been warned.\n**Reason:** ${reason}` +
                (dmSent ? '' : '\n\n<:warning:1562130172004540439> I could not deliver the warning DM.')
            );

        return message.channel.send({ embeds: [response] });
    }
};
