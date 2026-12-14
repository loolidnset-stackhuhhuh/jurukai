
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';

const APPROVE = '<:approve:1562121487165558947>';
const WARNING = '<:warning:1562130172004540439>';

const SUCCESS_COLOR = 0x57F287;
const WARNING_COLOR = 0xFEE75C;
const DENY_COLOR = 0xED4245;
const HELP_COLOR = 0x282A2E;

function response(description, color) {
    if (color === DENY_COLOR) {
        description = description.replace(
            '<:warning:1562130172004540439>',
            '<:deny:1562121610813513871>'
        );
    }

    return new EmbedBuilder()
        .setColor(color)
        .setDescription(description);
}

function normalize(value) {
    return value.toLowerCase().trim().replace(/\s+/g, ' ');
}

function buildHelp(client) {
    return new EmbedBuilder()
        .setColor(HELP_COLOR)
        .setAuthor({
            name: 'Jurukai Help',
            iconURL: client.user.displayAvatarURL({ size: 128 })
        })
        .setTitle('Command: role')
        .setDescription('Manage server roles.')
        .addFields({
            name: ' ',
            value: '```Syntax: ,role @user @role\nSyntax: ,role add @user @role\nSyntax: ,role remove @user @role\nSyntax: ,role all @role\nSyntax: ,role create <role name>\nSyntax: ,role delete <role name or ID>\nSyntax: ,role color <role> <hex> [second hex]\nSyntax: ,role icon <role> <emoji or clear>\n\nAlias: ,r\nExample: ,r add Marion Community\nExample: ,r all Community\nExample: ,r create Community\nExample: ,r delete Community\nExample: ,r color Community #FF0000 #0000FF\nExample: ,r icon Community ⭐```'
        })
        .setFooter({ text: 'Jurukai Help' });
}

function findMember(guild, query) {
    const normalized = normalize(query);

    const exact = guild.members.cache.filter(member =>
        normalize(member.displayName) === normalized ||
        normalize(member.user.username) === normalized
    );

    if (exact.size === 1) return { member: exact.first() };
    if (exact.size > 1) return { ambiguous: true };

    const partial = guild.members.cache.filter(member =>
        normalize(member.displayName).includes(normalized) ||
        normalize(member.user.username).includes(normalized)
    );

    if (partial.size === 1) return { member: partial.first() };
    if (partial.size > 1) return { ambiguous: true };

    return { member: null };
}

function findRole(guild, query) {
    const normalized = normalize(query);

    const exact = guild.roles.cache.filter(role =>
        normalize(role.name) === normalized
    );

    if (exact.size === 1) return { role: exact.first() };
    if (exact.size > 1) return { ambiguous: true };

    const partial = guild.roles.cache.filter(role =>
        normalize(role.name).includes(normalized)
    );

    if (partial.size === 1) return { role: partial.first() };
    if (partial.size > 1) return { ambiguous: true };

    return { role: null };
}

async function resolveRole(guild, query, mention) {
    if (mention) return { role: mention };

    if (/^\d{17,20}$/.test(query)) {
        return {
            role: await guild.roles.fetch(query).catch(() => null)
        };
    }

    return findRole(guild, query);
}

function validHex(value) {
    return /^#?[0-9a-fA-F]{6}$/.test(value);
}

function formatHex(value) {
    return value.startsWith('#') ? value.toUpperCase() : `#${value.toUpperCase()}`;
}

export default {
    name: 'role',
    aliases: ['r'],
    cooldown: 3,
    handlesPermissions: true,

    async execute(client, message, args) {
        const guild = message.guild;
        const isOwner = message.author.id === guild.ownerId;

        if (
            !isOwner &&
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

        if (!args.length) {
            return message.channel.send({ embeds: [buildHelp(client)] });
        }

        const firstArg = args[0].toLowerCase();

        if (firstArg === 'all') {
            const roleallCommand = [...client.commands.values()].find(
                command => command.name?.toLowerCase() === 'roleall'
            );

            if (!roleallCommand) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} The roleall command could not be loaded.`,
                            DENY_COLOR
                        )
                    ]
                });
            }

            return roleallCommand.execute(client, message, args.slice(1));
        }

        const botMember = guild.members.me;

        if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
            return message.channel.send({
                embeds: [
                    response(
                        `${WARNING} I need the **Manage roles** permission.`,
                        DENY_COLOR
                    )
                ]
            });
        }

        // Set a role's solid color or two-color gradient.
        if (firstArg === 'color') {
            const colorArgs = args.slice(1);

            if (colorArgs.length < 2 || !validHex(colorArgs[colorArgs.length - 1])) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} Use: \`,r color <role> <hex> [second hex]\``,
                            WARNING_COLOR
                        )
                    ]
                });
            }

            const hasSecondColor =
                colorArgs.length >= 3 &&
                validHex(colorArgs[colorArgs.length - 2]);

            const colorCount = hasSecondColor ? 2 : 1;
            const roleQuery = colorArgs.slice(0, -colorCount).join(' ').trim();

            if (!roleQuery) {
                return message.channel.send({
                    embeds: [
                        response(`${WARNING} Please provide a role name or ID.`, WARNING_COLOR)
                    ]
                });
            }

            const primaryColor = formatHex(colorArgs[colorArgs.length - colorCount]);
            const secondaryColor = hasSecondColor
                ? formatHex(colorArgs[colorArgs.length - 1])
                : null;

            const result = await resolveRole(
                guild,
                roleQuery,
                message.mentions.roles.first()
            );

            if (result.ambiguous) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} Multiple roles match **${roleQuery}**. Use the complete role name or ID.`,
                            WARNING_COLOR
                        )
                    ]
                });
            }

            const role = result.role;

            if (!role || role.id === guild.id || role.managed) {
                return message.channel.send({
                    embeds: [
                        response(`${WARNING} I couldn't find a valid role.`, WARNING_COLOR)
                    ]
                });
            }

            if (role.position >= botMember.roles.highest.position) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} I cannot manage that role. Move my highest role above it.`,
                            DENY_COLOR
                        )
                    ]
                });
            }

            if (!isOwner && role.position >= message.member.roles.highest.position) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} You cannot manage a role equal to or higher than your highest role.`,
                            DENY_COLOR
                        )
                    ]
                });
            }

            if (secondaryColor && !guild.features.includes('ENHANCED_ROLE_COLORS')) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} Two-color gradients require the server's **Enhanced Role Styles** perk.`,
                            DENY_COLOR
                        )
                    ]
                });
            }

            try {
                await role.setColors({
                    primaryColor,
                    secondaryColor,
                    tertiaryColor: null
                }, `Role color changed by ${message.author.tag}`);

                const description = secondaryColor
                    ? `${APPROVE} Updated ${role} to a gradient from **${primaryColor}** to **${secondaryColor}**.`
                    : `${APPROVE} Updated ${role} to **${primaryColor}**.`;

                return message.channel.send({
                    embeds: [response(description, SUCCESS_COLOR)],
                    allowedMentions: { parse: [] }
                });
            } catch (error) {
                console.error('[JURUMI] Role color update failed:', error);

                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} I couldn't change that role's color. Check the server's role-style features and my role permissions.`,
                            DENY_COLOR
                        )
                    ]
                });
            }
        }

        // Set or clear a role's Unicode emoji icon.
        if (firstArg === 'icon') {
            const iconArgs = args.slice(1);

            if (iconArgs.length < 2) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} Use: \`,r icon <role> <emoji or clear>\``,
                            WARNING_COLOR
                        )
                    ]
                });
            }

            const iconValue = iconArgs[iconArgs.length - 1];
            const roleQuery = iconArgs.slice(0, -1).join(' ').trim();

            const result = await resolveRole(
                guild,
                roleQuery,
                message.mentions.roles.first()
            );

            if (result.ambiguous) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} Multiple roles match **${roleQuery}**. Use the complete role name or ID.`,
                            WARNING_COLOR
                        )
                    ]
                });
            }

            const role = result.role;

            if (!role || role.id === guild.id || role.managed) {
                return message.channel.send({
                    embeds: [
                        response(`${WARNING} I couldn't find a valid role.`, WARNING_COLOR)
                    ]
                });
            }

            if (role.position >= botMember.roles.highest.position) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} I cannot manage that role. Move my highest role above it.`,
                            DENY_COLOR
                        )
                    ]
                });
            }

            if (!isOwner && role.position >= message.member.roles.highest.position) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} You cannot manage a role equal to or higher than your highest role.`,
                            DENY_COLOR
                        )
                    ]
                });
            }

            if (!guild.features.includes('ROLE_ICONS')) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} This server does not currently have the **Role Icons** feature.`,
                            DENY_COLOR
                        )
                    ]
                });
            }

            try {
                const clearIcon = iconValue.toLowerCase() === 'clear';

                await role.edit({
                    unicodeEmoji: clearIcon ? null : iconValue
                }, `Role icon changed by ${message.author.tag}`);

                return message.channel.send({
                    embeds: [
                        response(
                            clearIcon
                                ? `${APPROVE} Removed the icon from ${role}.`
                                : `${APPROVE} Set ${role}'s icon to ${iconValue}.`,
                            SUCCESS_COLOR
                        )
                    ],
                    allowedMentions: { parse: [] }
                });
            } catch (error) {
                console.error('[JURUMI] Role icon update failed:', error);

                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} I couldn't set that role icon. Make sure you're using a supported Unicode emoji and the server has Role Icons enabled.`,
                            DENY_COLOR
                        )
                    ]
                });
            }
        }

        // Create a role.
        if (firstArg === 'create') {
            const roleName = args.slice(1).join(' ').trim();

            if (!roleName) {
                return message.channel.send({
                    embeds: [
                        response(`${WARNING} Please provide a name for the new role.`, WARNING_COLOR)
                    ]
                });
            }

            if (roleName.length > 100) {
                return message.channel.send({
                    embeds: [
                        response(`${WARNING} Role names cannot be longer than 100 characters.`, WARNING_COLOR)
                    ]
                });
            }

            try {
                const newRole = await guild.roles.create({
                    name: roleName,
                    reason: `Role created by ${message.author.tag}`
                });

                return message.channel.send({
                    embeds: [
                        response(`${APPROVE} Successfully created ${newRole}.`, SUCCESS_COLOR)
                    ],
                    allowedMentions: { parse: [] }
                });
            } catch (error) {
                console.error('[JURUMI] Role creation failed:', error);

                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} I couldn't create that role. Check my permissions and role hierarchy.`,
                            DENY_COLOR
                        )
                    ]
                });
            }
        }

        // Delete a role.
        if (firstArg === 'delete') {
            const roleMention = message.mentions.roles.first();
            const roleQuery = args.slice(1).join(' ').trim();

            if (!roleMention && !roleQuery) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} Please provide a role name, mention, or ID to delete.`,
                            WARNING_COLOR
                        )
                    ]
                });
            }

            const result = await resolveRole(guild, roleQuery, roleMention);

            if (result.ambiguous) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} Multiple roles match **${roleQuery}**. Use the complete role name or ID.`,
                            WARNING_COLOR
                        )
                    ]
                });
            }

            const role = result.role;

            if (!role) {
                return message.channel.send({
                    embeds: [
                        response(`${WARNING} I couldn't find that role.`, WARNING_COLOR)
                    ]
                });
            }

            if (role.id === guild.id || role.managed) {
                return message.channel.send({
                    embeds: [
                        response(`${WARNING} That role cannot be deleted by this command.`, DENY_COLOR)
                    ]
                });
            }

            if (role.position >= botMember.roles.highest.position) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} I cannot delete that role. Move my highest role above it.`,
                            DENY_COLOR
                        )
                    ]
                });
            }

            if (!isOwner && role.position >= message.member.roles.highest.position) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} You cannot delete a role equal to or higher than your highest role.`,
                            DENY_COLOR
                        )
                    ]
                });
            }

            const deletedRoleName = role.name;

            try {
                await role.delete(`Role deleted by ${message.author.tag}`);

                return message.channel.send({
                    embeds: [
                        response(
                            `${APPROVE} Successfully deleted the role **${deletedRoleName}**.`,
                            SUCCESS_COLOR
                        )
                    ]
                });
            } catch (error) {
                console.error('[JURUMI] Role deletion failed:', error);

                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} I couldn't delete that role. Check my permissions and role hierarchy.`,
                            DENY_COLOR
                        )
                    ]
                });
            }
        }

        // Add, remove, or toggle a role on a member.
        let action = 'toggle';

        if (['add', 'remove'].includes(firstArg)) {
            action = args.shift().toLowerCase();
        }

        const mentionedMember = message.mentions.members.first();
        const mentionedRole = message.mentions.roles.first();

        let member;
        let role;

        if (mentionedMember) {
            member = mentionedMember;
        } else {
            const userQuery = args[0];

            if (!userQuery) {
                return message.channel.send({
                    embeds: [
                        response(`${WARNING} Please provide a member.`, WARNING_COLOR)
                    ]
                });
            }

            if (/^\d{17,20}$/.test(userQuery)) {
                member = await guild.members.fetch(userQuery).catch(() => null);
            } else {
                const result = findMember(guild, userQuery);

                if (result.ambiguous) {
                    return message.channel.send({
                        embeds: [
                            response(
                                `${WARNING} Multiple members match **${userQuery}**. Use their exact nickname, username, or ID.`,
                                WARNING_COLOR
                            )
                        ]
                    });
                }

                member = result.member;
            }
        }

        if (!member) {
            return message.channel.send({
                embeds: [
                    response(`${WARNING} I couldn't find that server member.`, WARNING_COLOR)
                ]
            });
        }

        if (mentionedRole) {
            role = mentionedRole;
        } else {
            const roleQuery = args.slice(1).join(' ');

            if (!roleQuery) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} Please provide a role name, mention, or ID.`,
                            WARNING_COLOR
                        )
                    ]
                });
            }

            const result = await resolveRole(guild, roleQuery, null);

            if (result.ambiguous) {
                return message.channel.send({
                    embeds: [
                        response(
                            `${WARNING} Multiple roles match **${roleQuery}**. Use the complete role name or ID.`,
                            WARNING_COLOR
                        )
                    ]
                });
            }

            role = result.role;
        }

        if (!role || role.id === guild.id || role.managed) {
            return message.channel.send({
                embeds: [
                    response(`${WARNING} I couldn't find a valid assignable role.`, WARNING_COLOR)
                ]
            });
        }

        if (role.position >= botMember.roles.highest.position) {
            return message.channel.send({
                embeds: [
                    response(
                        `${WARNING} I cannot manage that role. Move my highest role above it.`,
                        DENY_COLOR
                    )
                ]
            });
        }

        if (!isOwner && role.position >= message.member.roles.highest.position) {
            return message.channel.send({
                embeds: [
                    response(
                        `${WARNING} You cannot manage a role equal to or higher than your highest role.`,
                        DENY_COLOR
                    )
                ]
            });
        }

        const hasRole = member.roles.cache.has(role.id);

        if (action === 'add' && hasRole) {
            return message.channel.send({
                embeds: [
                    response(`${WARNING} ${member} already has ${role}.`, WARNING_COLOR)
                ],
                allowedMentions: { parse: [] }
            });
        }

        if (action === 'remove' && !hasRole) {
            return message.channel.send({
                embeds: [
                    response(`${WARNING} ${member} doesn't have ${role}.`, WARNING_COLOR)
                ],
                allowedMentions: { parse: [] }
            });
        }

        const shouldAdd = action === 'add' || (action === 'toggle' && !hasRole);

        try {
            if (shouldAdd) {
                await member.roles.add(role, `Role assigned by ${message.author.tag}`);

                return message.channel.send({
                    embeds: [
                        response(`${APPROVE} Successfully added ${role} to ${member}.`, SUCCESS_COLOR)
                    ],
                    allowedMentions: { parse: [] }
                });
            }

            await member.roles.remove(role, `Role removed by ${message.author.tag}`);

            return message.channel.send({
                embeds: [
                    response(`${APPROVE} Successfully removed ${role} from ${member}.`, SUCCESS_COLOR)
                ],
                allowedMentions: { parse: [] }
            });
        } catch (error) {
            console.error('[JURUMI] Role command failed:', error);

            return message.channel.send({
                embeds: [
                    response(
                        `${WARNING} I couldn't change that role. Check my permissions and role position.`,
                        DENY_COLOR
                    )
                ]
            });
        }
    }
};
