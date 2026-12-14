
import {
    EmbedBuilder,
    PermissionFlagsBits
} from 'discord.js';

import {
    getServerSetup,
    getJailedMember,
    removeJailedMember
} from '../../database/serverSetup.js';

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

function makeEmbed(color, description) {
    return new EmbedBuilder()
        .setColor(color)
        .setDescription(description);
}

function buildHelp(client) {
    return new EmbedBuilder()
        .setColor(COLORS.dashboard)
        .setAuthor({
            name: 'Jurukai Help',
            iconURL: client.user.displayAvatarURL({ size: 128 })
        })
        .setTitle('Command: unjail')
        .setDescription('Release a jailed member and restore their saved roles.')
        .addFields({
            name: ' ',
            value:
                '```Syntax: ,unjail <user> [reason]\n' +
                'Example: ,unjail marion\n' +
                'Example: ,unjail marion served time```',
            inline: false
        })
        .setFooter({ text: 'Jurukai Help' });
}

async function resolveMember(guild, input) {
    if (!input) return { member: null, ambiguous: false };

    const mention = input.match(/^<@!?(\d{17,20})>$/);
    const userId = mention?.[1] ||
        (/^\d{17,20}$/.test(input) ? input : null);

    if (userId) {
        return {
            member: await guild.members.fetch(userId).catch(() => null),
            ambiguous: false
        };
    }

    const query = input.toLowerCase();
    let members = [...guild.members.cache.values()];

    try {
        const searched = await guild.members.search({
            query: input,
            limit: 100
        });

        for (const member of searched.values()) {
            if (!members.some(existing => existing.id === member.id)) {
                members.push(member);
            }
        }
    } catch {
        // Continue with cached members.
    }

    const exact = members.filter(member => {
        const names = [
            member.user.username,
            member.user.globalName,
            member.displayName
        ].filter(Boolean);

        return names.some(name => name.toLowerCase() === query);
    });

    if (exact.length === 1) {
        return { member: exact[0], ambiguous: false };
    }

    if (exact.length > 1) {
        return { member: null, ambiguous: true };
    }

    const partial = members.filter(member => {
        const names = [
            member.user.username,
            member.user.globalName,
            member.displayName
        ].filter(Boolean);

        return names.some(name => name.toLowerCase().includes(query));
    });

    if (partial.length === 1) {
        return { member: partial[0], ambiguous: false };
    }

    return {
        member: null,
        ambiguous: partial.length > 1
    };
}

export default {
    name: 'unjail',
    aliases: [],
    cooldown: 3,
    requiredPermission: PermissionFlagsBits.ManageRoles,

    async execute(client, message, args) {
        const guild = message.guild;

        if (!args[0]) {
            return message.channel.send({
                embeds: [buildHelp(client)]
            });
        }

        if (!message.member.permissions.has(PermissionFlagsBits.ManageRoles)) {
            return message.channel.send({
                embeds: [
                    makeEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} You need **Manage Roles** to use this command.`
                    )
                ]
            });
        }

        try {
            const { member: target, ambiguous } =
                await resolveMember(guild, args[0]);

            if (ambiguous) {
                return message.channel.send({
                    embeds: [
                        makeEmbed(
                            COLORS.warning,
                            `${EMOJIS.warning} Multiple members match that name. Please use a full username, mention, or user ID.`
                        )
                    ]
                });
            }

            if (!target) {
                return message.channel.send({
                    embeds: [
                        makeEmbed(
                            COLORS.warning,
                            `${EMOJIS.warning} I couldn't find that server member.`
                        )
                    ]
                });
            }

            const setup = await getServerSetup(guild.id);

            if (!setup?.jail_role_id) {
                return message.channel.send({
                    embeds: [
                        makeEmbed(
                            COLORS.warning,
                            `${EMOJIS.warning} The jail system hasn't been configured. Run \`,setup\` first.`
                        )
                    ]
                });
            }

            const jailRole = guild.roles.cache.get(setup.jail_role_id);

            if (!jailRole) {
                return message.channel.send({
                    embeds: [
                        makeEmbed(
                            COLORS.error,
                            `${EMOJIS.deny} The configured Jailed role no longer exists. Run \`,setup\` again.`
                        )
                    ]
                });
            }

            const botMember = guild.members.me;

            if (
                !botMember.permissions.has([
                    PermissionFlagsBits.ManageRoles,
                    PermissionFlagsBits.ManageChannels
                ])
            ) {
                return message.channel.send({
                    embeds: [
                        makeEmbed(
                            COLORS.error,
                            `${EMOJIS.deny} Jurukai needs **Manage Roles** and **Manage Channels**.`
                        )
                    ]
                });
            }

            if (jailRole.position >= botMember.roles.highest.position) {
                return message.channel.send({
                    embeds: [
                        makeEmbed(
                            COLORS.error,
                            `${EMOJIS.deny} Jurukai's highest role must be above the Jailed role.`
                        )
                    ]
                });
            }

            const record = await getJailedMember(guild.id, target.id);

            if (!record) {
                return message.channel.send({
                    embeds: [
                        makeEmbed(
                            COLORS.warning,
                            `${EMOJIS.warning} That member isn't recorded as jailed.`
                        )
                    ]
                });
            }

            const reason = args.slice(1).join(' ') || 'No reason provided';

            // PostgreSQL JSONB normally returns an array.
            const savedRoles = Array.isArray(record.role_ids)
                ? record.role_ids
                : JSON.parse(record.role_ids || '[]');

            const restoredRoles = [];
            const skippedRoles = [];

            try {
                // Remove the explicit member overwrites applied during jail.
                for (const channel of guild.channels.cache.values()) {
                    const overwrite = channel.permissionOverwrites.cache.get(
                        target.id
                    );

                    if (overwrite) {
                        await channel.permissionOverwrites.delete(
                            target.id,
                            'Removing jail channel restrictions'
                        );
                    }
                }

                // Restore roles that still exist and are assignable.
                for (const roleId of savedRoles) {
                    const role = guild.roles.cache.get(roleId);

                    if (
                        !role ||
                        role.managed ||
                        role.id === guild.id ||
                        role.position >= botMember.roles.highest.position
                    ) {
                        skippedRoles.push(roleId);
                        continue;
                    }

                    if (!target.roles.cache.has(role.id)) {
                        await target.roles.add(
                            role,
                            `Restoring roles after jail: ${reason}`
                        );

                        restoredRoles.push(role);
                    }
                }

                // Remove the Jailed role after restoring saved roles.
                if (target.roles.cache.has(jailRole.id)) {
                    await target.roles.remove(
                        jailRole,
                        `Unjailed by ${message.author.tag}: ${reason}`
                    );
                }

                // Only delete the database record after the operation succeeds.
                await removeJailedMember(guild.id, target.id);

            } catch (error) {
                console.error('[JURUKAI UNJAIL] Restoration failure:', error);

                return message.channel.send({
                    embeds: [
                        makeEmbed(
                            COLORS.error,
                            `${EMOJIS.deny} I couldn't fully unjail that member. Their database record was kept so the restoration can be attempted again. Check Jurukai's role hierarchy and channel permissions.`
                        )
                    ]
                });
            }

            // DM the member.
            const dmEmbed = new EmbedBuilder()
                .setColor(COLORS.success)
                .setTitle('You have been unjailed')
                .setDescription(
                    `You have been **unj ailed** in **${guild.name}**. Your server access has been restored.`
                        .replace('unj ailed', 'unjailed')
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
                    },
                    {
                        name: 'Roles restored',
                        value: `${restoredRoles.length}`,
                        inline: true
                    },
                    {
                        name: 'Roles skipped',
                        value: `${skippedRoles.length}`,
                        inline: true
                    }
                )
                .setTimestamp();

            await target.send({
                embeds: [dmEmbed]
            }).catch(() => {});

            return message.channel.send('👍');

        } catch (error) {
            console.error('[JURUKAI UNJAIL] Error:', error);

            return message.channel.send({
                embeds: [
                    makeEmbed(
                        COLORS.error,
                        `${EMOJIS.deny} The unjail operation failed. Check Jurukai's role hierarchy, channel permissions, and database connection.`
                    )
                ]
            }).catch(() => {});
        }
    }
};
