
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';

function getUserId(input) {
    if (!input) return null;

    const mention = input.match(/^<@!?(\d{17,20})>$/);
    if (mention) return mention[1];

    return /^\d{17,20}$/.test(input) ? input : null;
}

function buildEmbed(description) {
    return new EmbedBuilder()
        .setColor(0x282A2E)
        .setDescription(description);
}

function buildHelp(client) {
    return new EmbedBuilder()
        .setColor(0x282A2E)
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
                embeds: [buildEmbed(
                    '<:warning:1562130172004540439> Usage: `,softban @user [reason]`'
                )]
            });
        }

        if (targetId === message.author.id) {
            return message.channel.send({
                embeds: [buildEmbed(
                    '<:warning:1562130172004540439> You cannot softban yourself.'
                )]
            });
        }

        if (targetId === guild.ownerId) {
            return message.channel.send({
                embeds: [buildEmbed(
                    '<:warning:1562130172004540439> You cannot softban the server owner.'
                )]
            });
        }

        const target = await guild.members.fetch(targetId).catch(() => null);

        if (!target) {
            return message.channel.send({
                embeds: [buildEmbed(
                    '<:warning:1562130172004540439> That user must be in the server to be softbanned.'
                )]
            });
        }

        if (
            message.author.id !== guild.ownerId &&
            message.member.roles.highest.comparePositionTo(target.roles.highest) <= 0
        ) {
            return message.channel.send({
                embeds: [buildEmbed(
                    '<:warning:1562130172004540439> You cannot softban someone with an equal or higher role.'
                )]
            });
        }

        if (!target.bannable) {
            return message.channel.send({
                embeds: [buildEmbed(
                    '<:warning:1562130172004540439> I cannot softban that user. Check my permissions and **role** position.'
                )]
            });
        }

        const reason = args.slice(1).join(' ') || 'No reason provided';

        try {
            await guild.members.ban(target, {
                deleteMessageSeconds: 7 * 24 * 60 * 60,
                reason: `${reason} | Softbanned by ${message.author.tag}`
            });

            await guild.bans.remove(
                targetId,
                `Softban completed by ${message.author.tag}`
            );

            return message.channel.send({
                embeds: [buildEmbed('👍')]
            });
        } catch (error) {
            console.error('[JURUKAI SOFTBAN] Error:', error);

            return message.channel.send({
                embeds: [buildEmbed(
                    '<:warning:1562130172004540439> The softban could not be completed.'
                )]
            });
        }
    }
};
