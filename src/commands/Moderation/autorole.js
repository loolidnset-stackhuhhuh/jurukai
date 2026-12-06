
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import {
    setAutoRole,
    getAutoRole,
    removeAutoRole
} from '../../database/autorole.js';

const APPROVE = '<:approve:1562121487165558947>';
const WARNING = '<:warning:1562130172004540439>';

const SUCCESS_COLOR = 0x57F287;
const WARNING_COLOR = 0xFEE75C;
const DENY_COLOR = 0xED4245;
const HELP_COLOR = 0x282A2E;

function response(description, color) {
    return new EmbedBuilder()
        .setColor(color)
        .setDescription(description);
}

function buildHelp(client) {
    return new EmbedBuilder()
        .setColor(HELP_COLOR)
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
    handlesPermissions: true,

    async execute(client, message, args) {
        const guild = message.guild;
        const action = args[0]?.toLowerCase();

        if (
            message.author.id !== guild.ownerId &&
            !message.member.permissions.has(PermissionFlagsBits.ManageRoles)
        ) {
            return message.channel.send({
                embeds: [
                    response(
                        `${WARNING} <@${message.author.id}>: You're **missing** the permission: **Manage roles**`,
                        WARNING_COLOR
                    )
                ]
            });
        }

        if (!action) {
            return message.channel.send({
                embeds: [buildHelp(client)]
            });
        }

        if (action === 'add') {
            const role =
                message.mentions.roles.first() ||
                (args[1]
                    ? await guild.roles.fetch(
                        args[1].replace(/[<@&>]/g, '')
                    ).catch(() => null)
                    : null);

            if (!role) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} Please mention a valid role.`,
                            WARNING_COLOR
                        )
                    ]
                });
            }

            if (role.id === guild.id || role.managed) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} That role cannot be used as an autorole.`,
                            WARNING_COLOR
                        )
                    ]
                });
            }

            if (role.position >= guild.members.me.roles.highest.position) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} I cannot assign that role. Move my role above it.`,
                            DENY_COLOR
                        )
                    ]
                });
            }

            if (
                message.author.id !== guild.ownerId &&
                role.position >= message.member.roles.highest.position
            ) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} You cannot configure a role equal to or higher than your highest role.`,
                            DENY_COLOR
                        )
                    ]
                });
            }

            await setAutoRole(guild.id, role.id);

            return message.channel.send({
                embeds: [
                    response(
                        `${APPROVE} Autorole has been set to <@&${role.id}>`,
                        SUCCESS_COLOR
                    )
                ],
                allowedMentions: { roles: [role.id] }
            });
        }

        if (action === 'remove') {
            const currentRoleId = await getAutoRole(guild.id);

            if (!currentRoleId) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} No autorole is currently configured.`,
                            WARNING_COLOR
                        )
                    ]
                });
            }

            await removeAutoRole(guild.id);

            return message.channel.send({
                embeds: [
                    response(
                        `${APPROVE} Autorole has been **removed**.`,
                        SUCCESS_COLOR
                    )
                ]
            });
        }

        if (action === 'list') {
            const roleId = await getAutoRole(guild.id);

            if (!roleId) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} No autorole is currently configured.`,
                            WARNING_COLOR
                        )
                    ]
                });
            }

            const role = await guild.roles.fetch(roleId).catch(() => null);

            if (!role) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} The configured autorole no longer exists. Use \`,autorole remove\` to clear it.`,
                            WARNING_COLOR
                        )
                    ]
                });
            }

            return message.channel.send({
                embeds: [
                    response(
                        `**Current autorole:** <@&${role.id}>`,
                        SUCCESS_COLOR
                    )
                ],
                allowedMentions: { roles: [role.id] }
            });
        }

        return message.channel.send({
            embeds: [buildHelp(client)]
        });
    }
};
