
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';

const COLORS = {
    warning: 0xFEE75C,
    error: 0xED4245,
    dashboard: 0x282A2E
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
        .setTitle('Command: ban')
        .setDescription('Ban a member or user from the server.')
        .addFields({
            name: ' ',
            value: '```Syntax: ,ban @user [reason]\nExample: ,ban @user Raiding```',
            inline: false
        })
        .setFooter({ text: 'Jurukai Help' });
}

export default {
    name: 'ban',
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
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} Usage: \`,ban @user [reason]\``
                    )
                ]
            });
        }

        if (targetId === message.author.id) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You cannot ban yourself.`
                    )
                ]
            });
        }

        if (targetId === guild.ownerId) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You cannot ban the server owner.`
                    )
                ]
            });
        }

        const target = await guild.members.fetch(targetId).catch(() => null);

        if (
            target &&
            message.author.id !== guild.ownerId &&
            message.member.roles.highest.comparePositionTo(target.roles.highest) <= 0
        ) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You cannot ban someone with an equal or higher role.`
                    )
                ]
            });
        }

        if (target && !target.bannable) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} I cannot ban that user. Check my permissions and role position.`
                    )
                ]
            });
        }

        const reason = args.slice(1).join(' ') || 'No reason provided';

        try {
            const targetUser = await client.users.fetch(targetId).catch(() => null);

            await guild.bans.create(targetId, {
                reason: `${reason} | Banned by ${message.author.tag}`
            });

            if (targetUser) {
                const dmEmbed = new EmbedBuilder()
                    .setColor(COLORS.error)
                    .setTitle('Banned')
                    .setDescription(
                        `You have been banned in **${guild.name}**.`
                    )
                    .setThumbnail(
                        guild.iconURL({ size: 256 }) || null
                    )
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

                await targetUser.send({
                    embeds: [dmEmbed]
                }).catch(() => {});
            }

            return message.channel.send('👍');

        } catch (error) {
            console.error('[JURUKAI BAN] Error:', error);

            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.error,
                        `${EMOJIS.deny} The ban could not be completed.`
                    )
                ]
            });
        }
    }
};
