
import {
    EmbedBuilder,
    PermissionsBitField
} from 'discord.js';

const COLORS = {
    success: 0x57F287,
    warning: 0xFEE75C,
    deny: 0xED4245
};

const MAX_TIMEOUT = 28 * 24 * 60 * 60 * 1000;

function parseDuration(input) {
    const match = input.match(/^(\d+)(s|m|h|d|w)$/i);

    if (!match) return null;

    const amount = Number(match[1]);
    const unit = match[2].toLowerCase();

    const multipliers = {
        s: 1000,
        m: 60 * 1000,
        h: 60 * 60 * 1000,
        d: 24 * 60 * 60 * 1000,
        w: 7 * 24 * 60 * 60 * 1000
    };

    const duration = amount * multipliers[unit];

    if (!Number.isSafeInteger(duration) || duration <= 0) {
        return null;
    }

    return duration;
}

function formatDuration(milliseconds) {
    const units = [
        ['day', 24 * 60 * 60 * 1000],
        ['hour', 60 * 60 * 1000],
        ['minute', 60 * 1000],
        ['second', 1000]
    ];

    for (const [name, value] of units) {
        if (milliseconds >= value) {
            const amount = Math.floor(milliseconds / value);
            return `${amount} ${name}${amount === 1 ? '' : 's'}`;
        }
    }

    return 'less than a second';
}

export default {
    name: 'timeout',
    aliases: [to],
    description: 'Times out a server member or removes their timeout.',
    usage: ',timeout @user <duration> [reason]',
    handlesPermissions: true,

    async execute(client, message, args) {
        const guild = message.guild;
        if (!guild) return;

        const isOwner = message.author.id === guild.ownerId;

        const hasPermission = message.member.permissions.has(
            PermissionsBitField.Flags.ModerateMembers
        );

        if (!isOwner && !hasPermission) {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.deny)
                        .setDescription(
                            `<:warning:1562130172004540439> @${message.author.username}: You're **missing** the permission: \`ModerateMembers\``
                        )
                ]
            });
        }

        const targetId =
            message.mentions.users.first()?.id ||
            args[0]?.replace(/[<@!>]/g, '');

        if (!targetId || !/^\d{17,20}$/.test(targetId)) {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.warning)
                        .setDescription(
                            '<:warning:1562130172004540439> Usage: `,timeout @user <duration> [reason]`\nExample: `,timeout @user 10m spamming`'
                        )
                ]
            });
        }

        const action = args[1]?.toLowerCase();

        if (!action) {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.warning)
                        .setDescription(
                            '<:warning:1562130172004540439> Please provide a timeout duration or `off`.'
                        )
                ]
            });
        }

        const removingTimeout = action === 'off';
        const duration = removingTimeout ? null : parseDuration(action);

        if (!removingTimeout && !duration) {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.warning)
                        .setDescription(
                            '<:warning:1562130172004540439> Invalid duration. Use seconds, minutes, hours, days, or weeks. Examples: `30s`, `10m`, `2h`, `1d`, `1w`.'
                        )
                ]
            });
        }

        if (duration && duration > MAX_TIMEOUT) {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.warning)
                        .setDescription(
                            '<:warning:1562130172004540439> The maximum timeout duration is **28 days**.'
                        )
                ]
            });
        }

        let target;

        try {
            target = await guild.members.fetch(targetId);
        } catch {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.deny)
                        .setDescription(
                            '<:deny:1562121610813513871> I couldn’t find that server member.'
                        )
                ]
            });
        }

        if (
            target.id === guild.ownerId ||
            target.id === client.user.id ||
            target.id === message.author.id
        ) {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.deny)
                        .setDescription(
                            '<:deny:1562121610813513871> You cannot timeout that member.'
                        )
                ]
            });
        }

        const botMember = guild.members.me;

        if (!botMember.permissions.has(
            PermissionsBitField.Flags.ModerateMembers
        )) {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.deny)
                        .setDescription(
                            '<:deny:1562121610813513871> I need the **Moderate Members** permission to do this.'
                        )
                ]
            });
        }

        if (target.roles.highest.position >= botMember.roles.highest.position) {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.deny)
                        .setDescription(
                            '<:deny:1562121610813513871> I cannot moderate someone whose highest role is equal to or higher than mine.'
                        )
                ]
            });
        }

        if (
            !isOwner &&
            target.roles.highest.position >= message.member.roles.highest.position
        ) {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.deny)
                        .setDescription(
                            '<:deny:1562121610813513871> You cannot moderate someone whose highest role is equal to or higher than yours.'
                        )
                ]
            });
        }

        const reason = args.slice(2).join(' ') || 'No reason provided';

        try {
            if (removingTimeout) {
                if (!target.communicationDisabledUntilTimestamp) {
                    return message.reply({
                        embeds: [
                            new EmbedBuilder()
                                .setColor(COLORS.warning)
                                .setDescription(
                                    `<:warning:1562130172004540439> ${target} is not currently timed out.`
                                )
                        ]
                    });
                }

                await target.timeout(null, reason);

                return message.reply({
                    embeds: [
                        new EmbedBuilder()
                            .setColor(COLORS.success)
                            .setDescription(
                                `<:approve:1562121487165558947> ${target}'s timeout has been **removed**.`
                            )
                    ]
                });
            }

            await target.timeout(duration, reason);

            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.success)
                        .setDescription(
                            `<:approve:1562121487165558947> ${target} has been timed out for **${formatDuration(duration)}**.\n**Reason:** ${reason}`
                        )
                ]
            });
        } catch (error) {
            console.error('[TIMEOUT] Command error:', error);

            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(COLORS.deny)
                        .setDescription(
                            '<:deny:1562121610813513871> I couldn't update that member’s timeout. Check my permissions and role hierarchy.'
                        )
                ]
            });
        }
    }
};
