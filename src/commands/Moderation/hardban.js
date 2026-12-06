
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { addHardban } from '../../database/hardban.js';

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
        .setTitle('Command: hardban')
        .setDescription('Hardban a user so only the server owner can unban them.')
        .addFields({
            name: ' ',
            value: '```Syntax: ,hardban @user [reason]\nExample: ,hardban @user Raiding```',
            inline: false
        })
        .setFooter({ text: 'Jurukai Help' });
}

export default {
    name: 'hardban',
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

        if (targetId === message.author.id) {
            return message.reply('You cannot hardban yourself.');
        }

        if (targetId === guild.ownerId) {
            return message.reply('You cannot hardban the server owner.');
        }

        const reason = args.slice(1).join(' ') || 'No reason provided.';

        try {
            await guild.bans.create(targetId, {
                reason: `${reason} | Hardbanned by ${message.author.tag}`
            });

            await addHardban(
                guild.id,
                targetId,
                reason,
                message.author.id
            );

            return message.channel.send('👍');
        } catch (error) {
            console.error('[HARDBAN] Error:', error);

            return message.reply(
                'I could not hardban that user. Check my permissions and role position.'
            );
        }
    }
};
