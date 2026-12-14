
import {
    EmbedBuilder,
    PermissionFlagsBits
} from 'discord.js';

import {
    getServerSetup,
    getJailedMember,
    saveJailedMember
} from '../../database/serverSetup.js';

const COLORS = {
    warning: 0xFEE75C,
    error: 0xED4245,
    success: 0x57F287,
    info: 0x303030,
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
        .setTitle('Command: jail')
        .setDescription('Jail a server member and restrict their channel access.')
        .addFields({
            name: ' ',
            value:
                '```Syntax: ,jail <user> [reason]\n' +
                'Example: ,jail marion\n' +
                'Example: ,jail marion spamming```',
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
        // Cached member matching remains available.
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
    name: 'jail',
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

            if (target.id === message.author.id) {
                return message.channel.send({
                    embeds: [
                        makeEmbed(
                            COLORS.warning,
                            `${EMOJIS.warning} You cannot jail yourself.`
                        )
                    ]
                });
            }

            if (target.id === guild.ownerId) {
                return message.channel.send({
                    embeds: [
                        makeEmbed(
                            COLORS.warning,
                            `${EMOJIS.warning} You cannot jail the server owner.`
                        )
                    ]
                });
            }

            if (
                message.author.id !== guild.ownerId &&
                message.member.roles.highest.comparePositionTo(target.roles.highest) <= 0
            ) {
                return message.channel.send({
                    embeds: [
                        makeEmbed(
                            COLORS.warning,
                            `${EMOJIS.warning} You cannot jail someone with an equal or higher role.`
                        )
                    ]
                });
            }

            const setup = await getServerSetup(guild.id);

            if (!setup?.jail_role_id || !setup?.jail_channel_id) {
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
            const jailChannel = guild.channels.cache.get(setup.jail_channel_id);
            const logsChannel = setup.logs_channel_id
                ? guild.channels.cache.get(setup.logs_channel_id)
                : null;

            if (!jailRole || !jailChannel) {
                return message.channel.send({
                    embeds: [
                        makeEmbed(
                            COLORS.error,
                            `${EMOJIS.deny} The configured jail role or jail channel no longer exists. Run \`,setup\` again.`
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

            if (
                jailRole.position >= botMember.roles.highest.position ||
                target.roles.highest.position >= botMember.roles.highest.position
            ) {
                return message.channel.send({
                    embeds: [
                        makeEmbed(
                            COLORS.error,
                            `${EMOJIS.deny} Jurukai's highest role must be above the Jailed role and every role held by the target.`
                        )
                    ]
                });
            }

            const existing = await getJailedMember(guild.id, target.id);

            if (existing) {
                return message.channel.send({
                    embeds: [
                        makeEmbed(
                            COLORS.warning,
                            `${EMOJIS.warning} That member is already jailed.`
                        )
                    ]
                });
            }

            const reason = args.slice(1).join(' ') || 'No reason provided';

            const savedRoles = target.roles.cache
                .filter(role =>
                    role.id !== guild.roles.everyone.id &&
                    !role.managed &&
                    role.position < botMember.roles.highest.position
                )
                .map(role => role.id);

            // Save the member's roles before changing anything.
            await saveJailedMember(
                guild.id,
                target.id,
                savedRoles,
                message.author.id
            );

            try {
                // Apply the jail role.
                await target.roles.add(
                    jailRole,
                    `Jailed by ${message.author.tag}: ${reason}`
                );

                // Remove the member's other assignable roles.
                for (const roleId of savedRoles) {
                    const role = guild.roles.cache.get(roleId);

                    if (role && target.roles.cache.has(roleId)) {
                        await target.roles.remove(
                            role,
                            'Removing roles during jail'
                        );
                    }
                }

                // Explicit member overwrites prevent old channel
                // permissions from bypassing the jail role.
                for (const channel of guild.channels.cache.values()) {
                    if (channel.id === jailChannel.id) {
                        await channel.permissionOverwrites.edit(target.id, {
                            ViewChannel: true,
                            SendMessages: true,
                            ReadMessageHistory: true,
                            AddReactions: false,
                            AttachFiles: false,
                            EmbedLinks: false
                        }, {
                            reason: 'Configure jailed member access'
                        });

                        continue;
                    }

                    await channel.permissionOverwrites.edit(target.id, {
                        ViewChannel: false
                    }, {
                        reason: 'Restrict jailed member channel access'
                    });
                }

                // Ensure the jail role itself can access the jail channel.
                await jailChannel.permissionOverwrites.edit(jailRole, {
                    ViewChannel: true,
                    SendMessages: true,
                    ReadMessageHistory: true
                });

                // Keep the logs channel hidden from the jailed member.
                if (logsChannel) {
                    await logsChannel.permissionOverwrites.edit(target.id, {
                        ViewChannel: false
                    });
                }

            } catch (error) {
                console.error('[JURUKAI JAIL] Partial jail failure:', error);

                // Best-effort rollback if the jail operation fails.
                await target.roles.remove(jailRole).catch(() => {});

                for (const roleId of savedRoles) {
                    const role = guild.roles.cache.get(roleId);

                    if (role && !target.roles.cache.has(roleId)) {
                        await target.roles.add(role).catch(() => {});
                    }
                }

                return message.channel.send({
                    embeds: [
                        makeEmbed(
                            COLORS.error,
                            `${EMOJIS.deny} The jail operation could not be fully completed. Some changes may need to be checked manually.`
                        )
                    ]
                });
            }

            // Notify the member inside the jail channel.
            await jailChannel.send({
                embeds: [
                    makeEmbed(
                        COLORS.info,
                        `<@${target.id}> you have been **jailed**. Please wait for a staff member.`
                    )
                ]
            });

            // DM the jailed member.
            const dmEmbed = new EmbedBuilder()
                .setColor(COLORS.error)
                .setTitle('You have been jailed')
                .setDescription(
                    `You have been **jailed** in **${guild.name}**.`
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
                .setFooter({
                    text: 'Please wait for a staff member in the jail channel.'
                })
                .setTimestamp();

            await target.send({
                embeds: [dmEmbed]
            }).catch(() => {});

            return message.channel.send('👍');

        } catch (error) {
            console.error('[JURUKAI JAIL] Error:', error);

            return message.channel.send({
                embeds: [
                    makeEmbed(
                        COLORS.error,
                        `${EMOJIS.deny} The jail operation failed. Check Jurukai's role hierarchy, channel permissions, and database connection.`
                    )
                ]
            }).catch(() => {});
        }
    }
};
