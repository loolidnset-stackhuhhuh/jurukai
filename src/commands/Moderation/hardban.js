
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { addHardban } from '../../database/hardban.js';

export default {
    name: 'hardban',
    description: 'Hardban a user so only the server owner can unban them.',
    usage: ',hardban @user [reason]',
    requiredPermission: PermissionFlagsBits.BanMembers,

    async execute(message, args) {
        const targetId = args[0]?.replace(/[<@!>]/g, '');

        if (!targetId || !/^\d{17,20}$/.test(targetId)) {
            const embed = new EmbedBuilder()
                .setColor(0x282A2E)
                .setAuthor({
                    name: 'Jurukai Help',
                    iconURL: message.client.user.displayAvatarURL()
                })
                .setTitle('Command: hardban')
                .setDescription('Hardban a user so only the server owner can unban them.')
                .addFields({
                    name: 'Syntax',
                    value: '```Syntax: ,hardban @user [reason]\nExample: ,hardban @user Raiding```'
                })
                .setFooter({ text: 'Jurukai Help' });

            return message.reply({ embeds: [embed] });
        }

        if (targetId === message.author.id) {
            return message.reply('You cannot hardban yourself.');
        }

        if (targetId === message.guild.ownerId) {
            return message.reply('You cannot hardban the server owner.');
        }

        const reason = args.slice(1).join(' ') || 'No reason provided.';

        try {
            await message.guild.members.ban(targetId, {
                reason: `${reason} | Hardbanned by ${message.author.tag}`
            });

            await addHardban(
                message.guild.id,
                targetId,
                reason,
                message.author.id
            );

            return message.channel.send('👍');
        } catch (error) {
            console.error('[HARDBAN] Error:', error);
            return message.reply('I could not hardban that user. Check my permissions and role position.');
        }
    }
};
