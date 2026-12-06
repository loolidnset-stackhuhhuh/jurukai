
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import {
    setAutoRole,
    getAutoRole,
    removeAutoRole
} from '../../database/autorole.js';

const WARNING = '<:warning:1562130172004540439>';

function buildHelp(client) {
    return new EmbedBuilder()
        .setColor(0x282A2E)
        .setAuthor({
            name: 'Jurukai Help',
            iconURL: client.user.displayAvatarURL({ size: 128 })
        })
        .setTitle('Command: autorole')
        .setDescription('Automatically give a role to members when they join.')
        .addFields({
            name: ' ',
            value: '```Syntax: ,autorole add @role\nSyntax: ,autorole remove\nSyntax: ,autorole list\n\nExample: ,autorole add @Member```',
            inline: false
        })
        .setFooter({ text: 'Jurukai Help' });
}

export default {
    name: 'autorole',
    aliases: [],
    cooldown: 3,
    requiredPermission: PermissionFlagsBits.ManageRoles,

    async execute(client, message, args) {
        const guild = message.guild;
        const action = args[0]?.toLowerCase();

        if (!action) {
            return message.channel.send({
                embeds: [buildHelp(client)]
            });
        }

        if (action === 'add') {
            const role =
                message.mentions.roles.first() ||
                (args[1]
                    ? await guild.roles.fetch(args[1].replace(/[<@&>]/g, '')).catch(() => null)
                    : null);

            if (!role) {
                return message.reply(`${WARNING} Please mention a valid role.`);
            }

            if (role.id === guild.id || role.managed) {
                return message.reply(`${WARNING} That role cannot be used as an autorole.`);
            }

            if (role.position >= guild.members.me.roles.highest.position) {
                return message.reply(`${WARNING} I cannot assign that role. Move my role above it.`);
            }

            if (
                message.author.id !== guild.ownerId &&
                role.position >= message.member.roles.highest.position
            ) {
                return message.reply(`${WARNING} You cannot configure a role equal to or higher than your highest role.`);
            }

            await setAutoRole(guild.id, role.id);

            return message.channel.send(
                `<:approve:1562121487165558947> Autorole has been set to **${role.name}**.`
            );
        }

        if (action === 'remove') {
            const currentRoleId = await getAutoRole(guild.id);

            if (!currentRoleId) {
                return message.reply(`${WARNING} No autorole is currently configured.`);
            }

            await removeAutoRole(guild.id);

            return message.channel.send(
                '<:approve:1562121487165558947> Autorole has been **removed**.'
            );
        }

        if (action === 'list') {
            const roleId = await getAutoRole(guild.id);

            if (!roleId) {
                return message.reply(`${WARNING} No autorole is currently configured.`);
            }

            const role = await guild.roles.fetch(roleId).catch(() => null);

            if (!role) {
                return message.reply(`${WARNING} The configured autorole no longer exists. Use ` + '` ,autorole remove`'.replace(' ', '') + ' to clear it.');
            }

            return message.channel.send(
                `**Current autorole:** ${role}`
            );
        }

        return message.channel.send({
            embeds: [buildHelp(client)]
        });
    }
};
