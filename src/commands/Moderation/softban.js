
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';

const COLORS = {
    dashboard: 0x282A2E,
    warning: 0xFEE75C,
    error: 0xED4245
};

const EMOJIS = {
    warning: '<:warning:1562130172004540439>',
    deny: '<:deny:1562121610813513871>'
};

function getUserId(input) {
    if (!input) return null;

    const mention = input.match(/^<@!?(\d{17,20})>$/);
    if (mention) return mention[1];

    return /^\d{17,20}$/.test(input) ? input : null;
}

function buildEmbed(color, description) {
    return new EmbedBuilder()
        .setColor(color)
        .setDescription(description);
}

function buildHelp(client) {
    return new EmbedBuilder()
        .setColor(COLORS.dashboard)
        .setAuthor({
            name: 'Jurukai Help',
            iconURL: client.user.displayAvatarURL({ size: 128 })
        })
        .setTitle('Command: softban')
        .setDescription(
            'Temporarily ban and unban a user to remove their recent messages.'
        )
        .addFields({
            name: ' ',
            value: '```Syntax: ,softban @user [reason]\nExample: ,softban @user Spamming```',
            inline: false
        })
        .setFooter({ text: 'Jurukai Help' });
}

export default {
    name: 'softban',
    aliases: [],
    cooldown: 3,
    requiredPermission: PermissionFlagsBits.BanMembers,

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
                    buildEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} Usage: \`,softban @user [reason]\``
                    )
                ]
            });
        }

        if (targetId === message.author.id) {
            return message.channel.send({
                embeds: [
                    buildEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You cannot softban yourself.`
                    )
                ]
            });
        }

        if (targetId === guild.ownerId) {
            return message.channel.send({
                embeds: [
                    buildEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You cannot softban the server owner.`
                    )
                ]
            });
        }

        const target = await guild.members.fetch(targetId).catch(() => null);

        if (!target) {
            return message.channel.send({
                embeds: [
                    buildEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} That user must be in the server to be softbanned.`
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
                    buildEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You cannot softban someone with an equal or higher role.`
                    )
                ]
            });
        }

        if (!target.bannable) {
            return message.channel.send({
                embeds: [
                    buildEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} I cannot softban that user. Check my permissions and **role** position.`
                    )
                ]
            });
        }

        const reason = args.slice(1).join(' ') || 'No reason provided';

        try {
            const dmEmbed = new EmbedBuilder()
                .setColor(COLORS.error)
                .setTitle('Softbanned')
                .setDescription(
                    `You have been softbanned from **${guild.name}**. Your recent messages were deleted.`
                )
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

            await guild.members.ban(target, {
                deleteMessageSeconds: 604800,
                reason: `${reason} | Softbanned by ${message.author.tag}`
            });

            await guild.bans.remove(
                targetId,
                `Softban completed by ${message.author.tag}`
            );

            return message.channel.send('👍');

        } catch (error) {
            console.error('[JURUKAI SOFTBAN] Error:', error);

            return message.channel.send({
                embeds: [
                    buildEmbed(
                        COLORS.error,
                        `${EMOJIS.deny} The softban could not be completed.`
                    )
                ]
            });
        }
    }
};
