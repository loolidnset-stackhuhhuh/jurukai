
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import {
    isHardbanned,
    removeHardban
} from '../../database/hardban.js';

const COLORS = {
    warning: 0xFEE75C,
    error: 0xED4245,
    success: 0x57F287,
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
        .setTitle('Command: unban')
        .setDescription('Unban a user from the server.')
        .addFields({
            name: ' ',
            value: '```Syntax: ,unban @user\nExample: ,unban 123456789012345678```',
            inline: false
        })
        .setFooter({ text: 'Jurukai Help' });
}

export default {
    name: 'unban',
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
                        `${EMOJIS.warning} Please provide a valid user mention or ID.`
                    )
                ]
            });
        }

        try {
            const hardbanned = await isHardbanned(guild.id, targetId);

            if (hardbanned && message.author.id !== guild.ownerId) {
                return message.channel.send({
                    embeds: [
                        responseEmbed(
                            COLORS.warning,
                            `${EMOJIS.warning} Only the **server owner** can unban this user.`
                        )
                    ]
                });
            }

            const targetUser = await client.users.fetch(targetId).catch(() => null);
            const reason = args.slice(1).join(' ') || 'No reason provided';

            await guild.bans.remove(
                targetId,
                args.slice(1).join(' ') || `Unbanned by ${message.author.tag}`
            );

            if (hardbanned) {
                await removeHardban(guild.id, targetId);
            }

            if (targetUser) {
                const dmEmbed = new EmbedBuilder()
                    .setColor(COLORS.success)
                    .setTitle('Unbanned')
                    .setDescription(
                        `You have been unbanned in **${guild.name}**.`
                    )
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
                    .setTimestamp();

                await targetUser.send({
                    embeds: [dmEmbed]
                }).catch(() => {});
            }

            return message.channel.send('👍');

        } catch (error) {
            console.error('[UNBAN] Error:', error);

            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.error,
                        `${EMOJIS.deny} I could not unban that user. Check the user ID and my permissions.`
                    )
                ]
            });
        }
    }
};
