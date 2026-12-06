import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';

const APPROVE = '<:approve:1562121487165558947>';
const WARNING = '<:warning:1562130172004540439>';

const SUCCESS_COLOR = 0x57F287;
const WARNING_COLOR = 0xFEE75C;
const DENY_COLOR = 0xED4245;
const HELP_COLOR = 0x282A2E;

// Any one of these permissions makes a role eligible to be stripped.
const STRIP_PERMISSIONS = [
    PermissionFlagsBits.Administrator,
    PermissionFlagsBits.ManageGuild,
    PermissionFlagsBits.ManageRoles,
    PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.ManageWebhooks,
    PermissionFlagsBits.ManageEmojisAndStickers,
    PermissionFlagsBits.ManageGuildExpressions,
    PermissionFlagsBits.ManageEvents,
    PermissionFlagsBits.ManageMessages,
    PermissionFlagsBits.ManageThreads,
    PermissionFlagsBits.ManageNicknames,
    PermissionFlagsBits.KickMembers,
    PermissionFlagsBits.BanMembers,
    PermissionFlagsBits.ModerateMembers,
    PermissionFlagsBits.MuteMembers,
    PermissionFlagsBits.DeafenMembers,
    PermissionFlagsBits.MoveMembers
].filter(permission => permission !== undefined);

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
        .setTitle('Command: strip')
        .setDescription('Remove server-management and moderation roles from a member.')
        .addFields({
            name: ' ',
            value: '```Syntax: ,strip @user\nSyntax: ,strip USER_ID\n\nExample: ,strip @user\nExample: ,strip 123456789012345678```'
        })
        .setFooter({ text: 'Jurukai Help' });
}

function getUserId(input) {
    if (!input) return null;

    const mention = input.match(/^<@!?(\d{17,20})>$/);

    if (mention) return mention[1];

    return /^\d{17,20}$/.test(input) ? input : null;
}

function hasStripPermission(role) {
    return STRIP_PERMISSIONS.some(permission =>
        role.permissions.has(permission)
    );
}

export default {
    name: 'strip',
    aliases: [],
    cooldown: 5,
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

        if (!args[0]) {
            return message.channel.send({
                embeds: [buildHelp(client)]
            });
        }

        const targetId = getUserId(args[0]);

        if (!targetId) {
            return message.channel.send({
                embeds: [
                    response(
                        `${WARNING} Please provide a valid member mention or user ID.`,
                        WARNING_COLOR
                    )
                ]
            });
        }

        if (targetId === guild.ownerId) {
            return message.channel.send({
                embeds: [
                    response(
                        `${WARNING} The server owner's roles cannot be stripped.`,
                        DENY_COLOR
                    )
                ]
            });
        }

        const target = await guild.members.fetch(targetId).catch(() => null);

        if (!target) {
            return message.channel.send({
                embeds: [
                    response(
                        `${WARNING} I couldn't find that server member.`,
                        WARNING_COLOR
                    )
                ]
            });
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

        if (target.id === botMember.id) {
            return message.channel.send({
                embeds: [
                    response(
                        `${WARNING} I cannot strip my own roles.`,
                        DENY_COLOR
                    )
                ]
            });
        }

        const eligibleRoles = target.roles.cache.filter(role =>
            role.id !== guild.id &&
            !role.managed &&
            hasStripPermission(role)
        );

        if (!eligibleRoles.size) {
            return message.channel.send({
                embeds: [
                    response(
                        `${WARNING} ${target} doesn't have any roles with server-management or moderation permissions.`,
                        WARNING_COLOR
                    )
                ],
                allowedMentions: { parse: [] }
            });
        }

        const removable = [];
        const skipped = [];

        for (const role of eligibleRoles.values()) {
            if (role.position >= botMember.roles.highest.position) {
                skipped.push(role.name);
                continue;
            }

            if (
                !isOwner &&
                role.position >= message.member.roles.highest.position
            ) {
                skipped.push(role.name);
                continue;
            }

            removable.push(role);
        }

        if (!removable.length) {
            return message.channel.send({
                embeds: [
                    response(
                        `${WARNING} I found moderator roles on ${target}, but none can be removed because of role hierarchy.`,
                        DENY_COLOR
                    )
                ],
                allowedMentions: { parse: [] }
            });
        }

        const removed = [];
        const failed = [];

        for (const role of removable) {
            try {
                await target.roles.remove(
                    role,
                    `Roles stripped by ${message.author.tag}`
                );

                removed.push(role.name);
            } catch (error) {
                console.error(`[JURUMI] Strip failed for role ${role.id}:`, error);
                failed.push(role.name);
            }
        }

        const description = [
            `${removed.length ? APPROVE : WARNING} Stripped **${removed.length}** moderator/server-management role(s) from ${target}.`,
            removed.length
                ? `\n**Removed:** ${removed.map(name => `\`${name}\``).join(', ')}`
                : '',
            skipped.length
                ? `\n**Skipped (role hierarchy):** ${skipped.map(name => `\`${name}\``).join(', ')}`
                : '',
            failed.length
                ? `\n**Failed to remove:** ${failed.map(name => `\`${name}\``).join(', ')}`
                : ''
        ].join('');

        return message.channel.send({
            embeds: [
                response(
                    description,
                    failed.length || skipped.length
                        ? WARNING_COLOR
                        : SUCCESS_COLOR
                )
            ],
            allowedMentions: { parse: [] }
        });
    }
};
