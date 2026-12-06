
const {
    EmbedBuilder,
    PermissionsBitField,
    PermissionFlagsBits
} = require('discord.js');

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
];

const COLORS = {
    success: 0x57F287,
    warning: 0xFEE75C,
    deny: 0xED4245,
    help: 0x282A2E
};

function hasManagementPermissions(role) {
    return MANAGEMENT_PERMISSIONS.some(permission =>
        role.permissions.has(permission)
    );
}

module.exports = {
    name: 'strip',
    aliases: [],
    description: 'Removes server-management and moderation roles from a member.',
    usage: ',strip @user',
    handlesPermissions: true,

    async execute(client, message, args) {
        const guild = message.guild;

        if (!guild) return;

        // Permission check
        const isOwner = message.author.id === guild.ownerId;
        const hasPermission = message.member.permissions.has(
            PermissionsBitField.Flags.ManageRoles
        );

        if (!isOwner && !hasPermission) {
            const embed = new EmbedBuilder()
                .setColor(COLORS.deny)
                .setDescription(
                    `<:warning:1562130172004540439> @${message.author.username}: You're **missing** the permission: \`ManageRoles\``
                );

            return message.reply({ embeds: [embed] });
        }

        // Resolve target
        const targetId =
            message.mentions.users.first()?.id ||
            args[0]?.replace(/[<@!>]/g, '');

        if (!targetId || !/^\d{17,20}$/.test(targetId)) {
            const embed = new EmbedBuilder()
                .setColor(COLORS.warning)
                .setDescription(
                    '<:warning:1562130172004540439> Please mention a member or provide their user ID.'
                );

            return message.reply({ embeds: [embed] });
        }

        let target;

        try {
            target = await guild.members.fetch(targetId);
        } catch {
            const embed = new EmbedBuilder()
                .setColor(COLORS.deny)
                .setDescription(
                    '<:deny:1562121610813513871> I couldn’t find that server member.'
                );

            return message.reply({ embeds: [embed] });
        }

        if (target.id === guild.ownerId) {
            const embed = new EmbedBuilder()
                .setColor(COLORS.deny)
                .setDescription(
                    '<:deny:1562121610813513871> The server owner cannot be stripped.'
                );

            return message.reply({ embeds: [embed] });
        }

        if (target.id === client.user.id) {
            const embed = new EmbedBuilder()
                .setColor(COLORS.deny)
                .setDescription(
                    '<:deny:1562121610813513871> I cannot strip my own roles.'
                );

            return message.reply({ embeds: [embed] });
        }

        // Check bot permissions
        const botMember = guild.members.me;

        if (!botMember.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
            const embed = new EmbedBuilder()
                .setColor(COLORS.deny)
                .setDescription(
                    '<:deny:1562121610813513871> I need the **Manage Roles** permission to do this.'
                );

            return message.reply({ embeds: [embed] });
        }

        const executorHighest = message.member.roles.highest;
        const botHighest = botMember.roles.highest;

        // Find every role that grants management/moderation permissions
        const matchingRoles = target.roles.cache.filter(role =>
            role.id !== guild.id && hasManagementPermissions(role)
        );

        if (matchingRoles.size === 0) {
            const embed = new EmbedBuilder()
                .setColor(COLORS.warning)
                .setDescription(
                    `<:warning:1562130172004540439> ${target} doesn't have any roles with server-management or moderation permissions.`
                );

            return message.reply({ embeds: [embed] });
        }

        const removed = [];
        const skipped = [];

        for (const role of matchingRoles.values()) {
            // Bot cannot remove roles at or above its highest role
            if (role.position >= botHighest.position || role.managed) {
                skipped.push(role.name);
                continue;
            }

            // Non-owners cannot remove roles at or above their highest role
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
            } catch {
                skipped.push(role.name);
            }
        }

        const description = [
            `<:approve:1562121487165558947> Removed **${removed.length}** management/moderation role(s) from ${target}.`,
            skipped.length
                ? `\n<:warning:1562130172004540439> Couldn't remove **${skipped.length}** role(s) because of role hierarchy or Discord restrictions:\n${skipped.slice(0, 10).map(name => `\`${name}\``).join(', ')}`
                : null
        ].filter(Boolean).join('\n');

        const embed = new EmbedBuilder()
            .setColor(removed.length ? COLORS.success : COLORS.warning)
            .setDescription(description);

        return message.reply({
            embeds: [embed],
            allowedMentions: { parse: [] }
        });
    }
};
