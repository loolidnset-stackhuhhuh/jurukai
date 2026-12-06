
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';

const DENY_COLOR = 0xED4245;

function getUserId(input) {
    if (!input) return null;

    const mention = input.match(/^<@!?(\d{17,20})>$/);
    if (mention) return mention[1];

    return /^\d{17,20}$/.test(input) ? input : null;
}

function buildHelp(client) {
    return new EmbedBuilder()
        .setColor(0x282A2E)
        .setAuthor({
            name: 'Jurukai Help',
            iconURL: client.user.displayAvatarURL({ size: 128 })
        })
        .setTitle('Command: kick')
        .setDescription('Kick a member from the server.')
        .addFields({
            name: ' ',
            value: '```Syntax: ,kick @user [reason]\nExample: ,kick @user Spamming```',
            inline: false
        })
        .setFooter({ text: 'Jurukai Help' });
}

export default {
    name: 'kick',
    aliases: [],
    cooldown: 3,
    requiredPermission: PermissionFlagsBits.KickMembers,

    async execute(client, message, args) {
        const guild = message.guild;

        if (!args[0]) {
            return message.channel.send({
                embeds: [buildHelp(client)]
            });
        }

        const targetId = getUserId(args[0]);

        if (!targetId) {
            return message.reply('<:warning:1562130172004540439> Usage: `,kick @user [reason]`');
        }

        if (targetId === message.author.id) {
            return message.reply('<:warning:1562130172004540439> You cannot kick yourself.');
        }

        if (targetId === guild.ownerId) {
            return message.reply('<:warning:1562130172004540439> You cannot kick the server owner.');
        }

        const target = await guild.members.fetch(targetId).catch(() => null);

        if (!target) {
            return message.reply('<:warning:1562130172004540439> That user is not a member of this server.');
        }

        if (!target.kickable) {
            return message.reply('<:warning:1562130172004540439> I cannot kick that user. Check my permissions and role position.');
        }

        if (
            message.author.id !== guild.ownerId &&
            message.member.roles.highest.comparePositionTo(target.roles.highest) <= 0
        ) {
            return message.reply('<:warning:1562130172004540439> You cannot kick someone with an equal or higher role.');
        }

        const reason = args.slice(1).join(' ') || 'No reason provided';

        try {
            await target.kick(`${reason} | Kicked by ${message.author.tag}`);

            const dmEmbed = new EmbedBuilder()
                .setColor(DENY_COLOR)
                .setTitle('Kicked')
                .setDescription(`You have been kicked from **${guild.name}**.`)
                .setThumbnail(guild.iconURL({ size: 256 }) || null)
                .addFields(
                    { name: 'Moderator', value: message.author.tag, inline: false },
                    { name: 'Reason', value: reason, inline: false }
                )
                .setFooter({
                    text: 'If you would like to dispute this punishment, contact a staff member.'
                })
                .setTimestamp();

            await target.user.send({ embeds: [dmEmbed] }).catch(() => {});

            return message.channel.send('👍');
        } catch (error) {
            console.error('[JURUKAI KICK] Error:', error);
            return message.reply('<:warning:1562130172004540439> The kick could not be completed.');
        }
    }
};
