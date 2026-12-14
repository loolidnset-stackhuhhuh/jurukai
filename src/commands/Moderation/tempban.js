
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { addTempBan } from '../../database/tempban.js';

const COLORS = {
    warning: 0xFEE75C,
    error: 0xED4245,
    success: 0x57F287,
    dashboard: 0x282A2E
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

function getUserId(input) {
    if (!input) return null;

    const mention = input.match(/^<@!?(\d{17,20})>$/);
    if (mention) return mention[1];

    return /^\d{17,20}$/.test(input) ? input : null;
}

function parseDuration(input) {
    const match = input?.match(/^(\d+)(m|h|d|w)$/i);
    if (!match) return null;

    const amount = Number(match[1]);
    const units = {
        m: 60000,
        h: 3600000,
        d: 86400000,
        w: 604800000
    };

    const duration = amount * units[match[2].toLowerCase()];

    if (
        !Number.isSafeInteger(duration) ||
        duration < 60000 ||
        duration > 365 * 86400000
    ) return null;

    return duration;
}

function buildHelp(client) {
    return new EmbedBuilder()
        .setColor(COLORS.dashboard)
        .setAuthor({
            name: 'Jurukai Help',
            iconURL: client.user.displayAvatarURL({ size: 128 })
        })
        .setTitle('Command: tempban')
        .setDescription('Temporarily ban a user from the server.')
        .addFields({
            name: ' ',
            value: '```Syntax: ,tempban @user <duration> [reason]\nExample: ,tempban @user 1d Raiding```'
        })
        .setFooter({ text: 'Jurukai Help' });
}

export default {
    name: 'tempban',
    aliases: [],
    cooldown: 3,
    requiredPermission: PermissionFlagsBits.BanMembers,

    async execute(client, message, args) {
        const guild = message.guild;

        if (!args.length) {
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
                        `${EMOJIS.warning} Usage: \`,tempban @user <duration> [reason]\``
                    )
                ]
            });
        }

        const duration = parseDuration(args[1]);

        if (!duration) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} Provide a valid duration: \`1m\`, \`1h\`, \`1d\`, or \`1w\` (maximum 365d).`
                    )
                ]
            });
        }

        if (targetId === message.author.id || targetId === guild.ownerId) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You cannot tempban yourself or the server owner.`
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
                        `${EMOJIS.warning} You cannot tempban someone with an equal or higher role.`
                    )
                ]
            });
        }

        if (target && !target.bannable) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} I cannot tempban that user. Check my permissions and role position.`
                    )
                ]
            });
        }

        if (!guild.members.me?.permissions.has(PermissionFlagsBits.BanMembers)) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} I do not have permission to ban members.`
                    )
                ]
            });
        }

        const reason = args.slice(2).join(' ') || 'No reason provided';
        const expiresAt = new Date(Date.now() + duration);

        try {
            await guild.bans.create(targetId, {
                reason: `Temporary ban by ${message.author.tag}: ${reason}`
            });

            try {
                await addTempBan(guild.id, targetId, reason, expiresAt);
            } catch (dbError) {
                console.error('[TEMPBAN] Database error:', dbError);

                const reverted = await guild.bans.remove(
                    targetId,
                    'Temporary ban record could not be saved; reverting ban.'
                ).then(() => true).catch(() => false);

                return message.channel.send({
                    embeds: [
                        responseEmbed(
                            COLORS.error,
                            reverted
                                ? `${EMOJIS.deny} The temporary ban could not be saved. The ban was reverted.`
                                : `${EMOJIS.deny} The temporary ban record could not be saved, and the ban could not be reverted automatically. Please check the ban list.`
                        )
                    ]
                });
            }

            try {
                const user = target?.user || await client.users.fetch(targetId);

                const dmEmbed = new EmbedBuilder()
                    .setColor(COLORS.error)
                    .setTitle('Temporarily Banned')
                    .setDescription(
                        `You have been temporarily banned from **${guild.name}**.`
                    )
                    .setThumbnail(guild.iconURL({ size: 256 }) || null)
                    .addFields(
                        {
                            name: 'Moderator',
                            value: message.author.tag,
                            inline: false
                        },
                        {
                            name: 'Duration',
                            value: args[1],
                            inline: false
                        },
                        {
                            name: 'Reason',
                            value: reason,
                            inline: false
                        },
                        {
                            name: 'Expires',
                            value: `<t:${Math.floor(expiresAt.getTime() / 1000)}:F>`,
                            inline: false
                        }
                    )
                    .setFooter({
                        text: 'If you would like to dispute this punishment, contact a staff member.'
                    })
                    .setTimestamp();

                await user.send({ embeds: [dmEmbed] }).catch(() => {});
            } catch (dmError) {
                console.error('[TEMPBAN] DM notification failed:', dmError);
            }

            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.success,
                        `${EMOJIS.approve} <@${targetId}> has been **temporarily banned**.\n\n**Duration:** <t:${Math.floor(expiresAt.getTime() / 1000)}:R>\n**Reason:** ${reason}`
                    )
                ]
            });

        } catch (error) {
            console.error('[TEMPBAN] Error:', error);

            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.error,
                        `${EMOJIS.deny} I could not complete the temporary ban. Check my permissions and role position.`
                    )
                ]
            });
        }
    }
};
