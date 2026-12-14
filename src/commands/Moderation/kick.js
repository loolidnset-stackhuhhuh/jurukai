
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';

const COLORS = {
    warning: 0xFEE75C,
    error: 0xED4245,
    dashboard: 0x303030
};

const EMOJIS = {
    warning: '<:warning:1562130172004540439>',
    deny: '<:deny:1562121610813513871>'
};

function responseEmbed(color, description) {
    return new EmbedBuilder()
        .setColor(color)
        .setDescription(description);
}

function getUserId(input) {
    if (!input) return null;

    const mention = input.match(/^<@!?(\d{17,20})>$/);
    if (mention) return mention[1];

    return /^\d{17,20}$/.test(input) ? input : null;
}

function buildHelp(client) {
    return new EmbedBuilder()
        .setColor(COLORS.dashboard)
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
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} Usage: \`,kick @user [reason]\``
                    )
                ]
            });
        }

        if (targetId === message.author.id) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You cannot kick yourself.`
                    )
                ]
            });
        }

        if (targetId === guild.ownerId) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You cannot kick the server owner.`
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

        if (
            message.author.id !== guild.ownerId &&
            message.member.roles.highest.comparePositionTo(target.roles.highest) <= 0
        ) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You cannot kick someone with an equal or higher role.`
                    )
                ]
            });
        }

        if (!target.kickable) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} I cannot kick that user. Check my permissions and role position.`
                    )
                ]
            });
        }

        const reason = args.slice(1).join(' ') || 'No reason provided';

        try {
            const dmEmbed = new EmbedBuilder()
                .setColor(COLORS.error)
                .setTitle('Kicked')
                .setDescription(`You have been kicked from **${guild.name}**.`)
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
                    text: 'If you would like to dispute this punishment, contact a staff member.'
                })
                .setTimestamp();

            await target.kick(
                `${reason} | Kicked by ${message.author.tag}`
            );

            await target.user.send({
                embeds: [dmEmbed]
            }).catch(() => {});

            return message.channel.send('👍');

        } catch (error) {
            console.error('[JURUKAI KICK] Error:', error);

            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.error,
                        `${EMOJIS.deny} The kick could not be completed.`
                    )
                ]
            });
        }
    }
};
