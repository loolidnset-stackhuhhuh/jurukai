
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';

const COLORS = {
    dashboard: 0x282A2E,
    info: 0x303030,
    warning: 0xFEE75C,
    error: 0xED4245,
    success: 0x57F287
};

const EMOJIS = {
    warning: '<:warning:1562130172004540439>',
    deny: '<:deny:1562121610813513871>',
    approve: '<:approve:1562121487165558947>'
};

const DEFAULT_TIMEOUT = 5 * 60 * 1000;
const MAX_TIMEOUT = 28 * 24 * 60 * 60 * 1000;

function parseDuration(value) {
    const match = value?.match(/^(\d+)(s|m|h|d|w)$/i);
    if (!match) return null;

    const units = {
        s: 1000,
        m: 60000,
        h: 3600000,
        d: 86400000,
        w: 604800000
    };

    const duration = Number(match[1]) * units[match[2].toLowerCase()];

    return Number.isSafeInteger(duration) &&
        duration > 0 &&
        duration <= MAX_TIMEOUT
        ? duration
        : null;
}

function formatDuration(ms) {
    const units = [
        ['week', 604800000],
        ['day', 86400000],
        ['hour', 3600000],
        ['minute', 60000],
        ['second', 1000]
    ];

    const result = [];

    for (const [name, size] of units) {
        const amount = Math.floor(ms / size);

        if (amount > 0) {
            result.push(`${amount} ${name}${amount === 1 ? '' : 's'}`);
            ms %= size;
        }
    }

    return result.join(' ') || '0 seconds';
}

function getTargetId(input) {
    if (!input) return null;

    const mention = input.match(/^<@!?(\d{17,20})>$/);
    if (mention) return mention[1];

    return /^\d{17,20}$/.test(input) ? input : null;
}

function responseEmbed(color, emoji, description) {
    return new EmbedBuilder()
        .setColor(color)
        .setDescription(`${emoji} ${description}`);
}

function warningEmbed(description) {
    return responseEmbed(COLORS.warning, EMOJIS.warning, description);
}

function errorEmbed(description) {
    return responseEmbed(COLORS.error, EMOJIS.deny, description);
}

function helpEmbed(client) {
    return new EmbedBuilder()
        .setColor(COLORS.dashboard)
        .setAuthor({
            name: 'Jurukai Help',
            iconURL: client.user.displayAvatarURL({ size: 128 })
        })
        .setTitle('Command: timeout')
        .setDescription('Temporarily prevent a server member from communicating.')
        .addFields({
            name: 'Usage',
            value: [
                '`,timeout @user`',
                '`,to @user`',
                '`,timeout @user <duration> [reason]`',
                '',
                '**Example:**',
                '`,timeout @user` — 5 minutes',
                '`,timeout @user 10m Spamming`',
                '',
                '**Durations:** `30s`, `5m`, `2h`, `1d`, `1w`',
                '**Default:** `5 minutes`',
                '**Maximum:** `28 days`'
            ].join('\n')
        });
}

export default {
    name: 'timeout',
    aliases: ['to'],
    cooldown: 3,
    requiredPermission: PermissionFlagsBits.ModerateMembers,
    description: 'Timeout a server member.',
    usage: ',timeout @user [duration] [reason]',

    async execute(client, message, args) {
        const guild = message.guild;

        if (!guild || !message.member) return;

        if (!args[0]) {
            return message.channel.send({
                embeds: [helpEmbed(client)]
            });
        }

        const targetId = getTargetId(args[0]);

        if (!targetId) {
            return message.channel.send({
                embeds: [
                    warningEmbed('Invalid user. Mention a member or provide their user ID.')
                ]
            });
        }

        const suppliedDuration = parseDuration(args[1]);
        const duration = suppliedDuration || DEFAULT_TIMEOUT;
        const reason = args.slice(suppliedDuration ? 2 : 1)
            .join(' ')
            .trim() || 'No reason provided';

        if (
            message.author.id !== guild.ownerId &&
            !message.member.permissions.has(PermissionFlagsBits.ModerateMembers)
        ) {
            return message.channel.send({
                embeds: [
                    warningEmbed('You need the `Moderate Members` permission.')
                ]
            });
        }

        if (targetId === message.author.id) {
            return message.channel.send({
                embeds: [warningEmbed('You cannot timeout yourself.')]
            });
        }

        if (targetId === guild.ownerId) {
            return message.channel.send({
                embeds: [warningEmbed('You cannot timeout the server owner.')]
            });
        }

        if (targetId === client.user.id) {
            return message.channel.send({
                embeds: [warningEmbed('You cannot timeout me.')]
            });
        }

        const target = await guild.members.fetch(targetId).catch(() => null);

        if (!target) {
            return message.channel.send({
                embeds: [
                    warningEmbed("I couldn't find that member in this server.")
                ]
            });
        }

        const botMember = guild.members.me;

        if (
            !botMember ||
            !botMember.permissions.has(PermissionFlagsBits.ModerateMembers)
        ) {
            return message.channel.send({
                embeds: [
                    errorEmbed('I need the `Moderate Members` permission.')
                ]
            });
        }

        if (
            target.roles.highest.comparePositionTo(botMember.roles.highest) >= 0
        ) {
            return message.channel.send({
                embeds: [
                    warningEmbed('I cannot timeout someone with an equal or higher role than mine.')
                ]
            });
        }

        if (
            message.author.id !== guild.ownerId &&
            target.roles.highest.comparePositionTo(message.member.roles.highest) >= 0
        ) {
            return message.channel.send({
                embeds: [
                    warningEmbed('You cannot timeout someone with an equal or higher role.')
                ]
            });
        }

        const safeReason = reason.slice(0, 900);
        const durationText = formatDuration(duration);

        try {
            await target.timeout(
                duration,
                `${safeReason} | Timed out by ${message.author.tag}`.slice(0, 512)
            );
        } catch (error) {
            console.error('[JURUKAI TIMEOUT] Error:', error);

            if (error.code === 50013) {
                return message.channel.send({
                    embeds: [
                        errorEmbed("I don't have permission to timeout that member.")
                    ]
                });
            }

            return message.channel.send({
                embeds: [
                    errorEmbed('The timeout could not be completed. Check my permissions and try again.')
                ]
            });
        }

        const dmEmbed = new EmbedBuilder()
            .setColor(COLORS.error)
            .setTitle('You have been timed out')
            .setDescription(`You have been timed out in **${guild.name}**.`)
            .addFields(
                {
                    name: 'Moderator',
                    value: message.author.tag
                },
                {
                    name: 'Duration',
                    value: durationText
                },
                {
                    name: 'Reason',
                    value: safeReason
                }
            )
            .setTimestamp();

        if (guild.iconURL()) {
            dmEmbed.setThumbnail(guild.iconURL({ size: 256 }));
        }

        try {
            await target.send({ embeds: [dmEmbed] });
        } catch {
            console.warn(`[TIMEOUT] Could not DM ${target.user.tag}.`);
        }

        const successEmbed = responseEmbed(
            COLORS.success,
            EMOJIS.approve,
            `${target} has been timed out for **${durationText}**.`
        );

        return message.channel.send({
            embeds: [successEmbed]
        });
    }
};
