
import {
    EmbedBuilder,
    PermissionsBitField,
    PermissionFlagsBits
} from 'discord.js';

const MANAGEMENT_PERMISSIONS = [
    PermissionFlagsBits.Administrator,
    PermissionFlagsBits.ManageGuild,
    PermissionFlagsBits.ManageRoles,
    PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.ManageWebhooks,
    PermissionFlagsBits.ManageGuildExpressions,
    PermissionFlagsBits.ManageEvents,
    PermissionFlagsBits.ManageMessages,
    PermissionFlagsBits.ManageThreads,
    PermissionFlagsBits.ManageNicknames,
    PermissionFlagsBits.KickMembers,
    PermissionFlagsBits.BanMembers,
    PermissionFlagsBits.ModerateMembers,
    PermissionFlagsBits.ViewAuditLog,
    PermissionFlagsBits.MuteMembers,
    PermissionFlagsBits.DeafenMembers,
    PermissionFlagsBits.MoveMembers
].filter(permission => permission !== undefined);

const COLORS = {
    success: 0x57F287,
    warning: 0xFEE75C,
    error: 0xED4245
};

const EMOJIS = {
    approve: '<:approve:1562121487165558947>',
    warning: '<:warning:1562130172004540439>',
    deny: '<:deny:1562121610813513871>'
};

function responseEmbed(color, description) {
    return new EmbedBuilder()
        .setColor(color)
        .setDescription(description);
}

function hasManagementPermissions(role) {
    return MANAGEMENT_PERMISSIONS.some(permission =>
        role.permissions.has(permission)
    );
}

export default {
    name: 'strip',
    aliases: [],
    description: 'Removes server-management and moderation roles from a member.',
    usage: ',strip @user',
    handlesPermissions: true,

    async execute(client, message, args) {
        const guild = message.guild;
        if (!guild) return;

        const isOwner = message.author.id === guild.ownerId;
        const hasPermission = message.member.permissions.has(
            PermissionsBitField.Flags.ManageRoles
        );

        if (!isOwner && !hasPermission) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} <@${message.author.id}>: You're **missing** the permission: \`ManageRoles\``
                    )
                ]
            });
        }

        const targetId =
            message.mentions.users.first()?.id ||
            args[0]?.replace(/[<@!>]/g, '');

        if (!targetId || !/^\d{17,20}$/.test(targetId)) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} Please mention a member or provide their user ID.`
                    )
                ]
            });
        }

        let target;

        try {
            target = await guild.members.fetch(targetId);
        } catch {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} I couldn't find that server member.`
                    )
                ]
            });
        }

        if (target.id === guild.ownerId || target.id === client.user.id) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} That member cannot be stripped.`
                    )
                ]
            });
        }

        const botMember = guild.members.me;

        if (!botMember?.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.error,
                        `${EMOJIS.deny} I need the **Manage Roles** permission to do this.`
                    )
                ]
            });
        }

        const executorHighest = message.member.roles.highest;
        const botHighest = botMember.roles.highest;

        const matchingRoles = target.roles.cache.filter(role =>
            role.id !== guild.id && hasManagementPermissions(role)
        );

        if (matchingRoles.size === 0) {
            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} ${target} doesn't have any roles with server-management or moderation permissions.`
                    )
                ]
            });
        }

        const removed = [];
        const skipped = [];

        for (const role of matchingRoles.values()) {
            if (role.position >= botHighest.position || role.managed) {
                skipped.push(role.name);
                continue;
            }

            if (!isOwner && role.position >= executorHighest.position) {
                skipped.push(role.name);
                continue;
            }

            try {
                await target.roles.remove(
                    role.id,
                    `Role strip requested by ${message.author.tag}`
                );
                removed.push(role.name);
            } catch (error) {
                console.error(`[STRIP] Could not remove role ${role.name}:`, error);
                skipped.push(role.name);
            }
        }

        const description = [
            `${EMOJIS.approve} Removed **${removed.length}** management/moderation role(s) from ${target}.`,
            skipped.length
                ? `${EMOJIS.warning} Couldn't remove **${skipped.length}** role(s) because of role hierarchy or Discord restrictions:\n${skipped.slice(0, 10).map(name => `\`${name}\``).join(', ')}`
                : null
        ].filter(Boolean).join('\n\n');

        return message.channel.send({
            embeds: [
                responseEmbed(
                    removed.length ? COLORS.success : COLORS.warning,
                    description
                )
            ],
            allowedMentions: { parse: [] }
        });
    }
};
