
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import {
    isHardbanned,
    removeHardban
} from '../../database/hardban.js';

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
            return message.reply('Invalid user mention or ID.');
        }

        try {
            const hardbanned = await isHardbanned(
                guild.id,
                targetId
            );

            if (hardbanned && message.author.id !== guild.ownerId) {
    const embed = new EmbedBuilder()
        .setColor(0xF9E838)
        .setDescription(
            '<:warning:1562130172004540439> only the **server owner** can unban this user.'
        );

    return message.channel.send({ embeds: [embed] });
}

            await guild.bans.remove(
                targetId,
                args.slice(1).join(' ') || `Unbanned by ${message.author.tag}`
            );

            if (hardbanned) {
                await removeHardban(guild.id, targetId);
            }

            return message.channel.send('👍');
        } catch (error) {
            console.error('[UNBAN] Error:', error);

            return message.reply(
                'I could not unban that user. Check the user ID and my permissions.'
            );
        }
    }
};
