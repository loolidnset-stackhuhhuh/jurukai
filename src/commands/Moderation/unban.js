
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import {
    isHardbanned,
    removeHardban
} from '../../database/hardban.js';

export default {
    name: 'unban',
    description: 'Unban a user from the server.',
    usage: ',unban @user [reason]',
    requiredPermission: PermissionFlagsBits.BanMembers,

    async execute(message, args) {
        const targetId = args[0]?.replace(/[<@!>]/g, '');

        if (!targetId || !/^\d{17,20}$/.test(targetId)) {
            const embed = new EmbedBuilder()
                .setColor(0x282A2E)
                .setAuthor({
                    name: 'Jurukai Help',
                    iconURL: message.guild.client.user.displayAvatarURL()
                })
                .setTitle('Command: unban')
                .setDescription('Unban a user from the server.')
                .addFields({
                    name: 'Syntax',
                    value: '```Syntax: ,unban @user\nExample: ,unban 123456789012345678```'
                })
                .setFooter({ text: 'Jurukai Help' });

            return message.reply({ embeds: [embed] });
        }

        const hardbanned = await isHardbanned(
            message.guild.id,
            targetId
        );

        if (hardbanned && message.author.id !== message.guild.ownerId) {
            return message.reply('Only the server owner can unban a hardbanned user.');
        }

        try {
            await message.guild.bans.remove(
                targetId,
                args.slice(1).join(' ') || `Unbanned by ${message.author.tag}`
            );

            if (hardbanned) {
                await removeHardban(message.guild.id, targetId);
            }

            return message.channel.send('👍');
        } catch (error) {
            console.error('[UNBAN] Error:', error);
            return message.reply('I could not unban that user. Check the user ID and my permissions.');
        }
    }
};
