
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';

const WARNING = '<:warning:1562130172004540439>';
const APPROVE = '<:approve:1562121487165558947>';

const SUCCESS_COLOR = 0x282A2E;
const ERROR_COLOR = 0xED4245;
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
        ['w', 604800000],
        ['d', 86400000],
        ['h', 3600000],
        ['m', 60000],
        ['s', 1000]
    ];

    const result = [];

    for (const [name, size] of units) {
        const amount = Math.floor(ms / size);

        if (amount > 0) {
            result.push(`${amount}${name}`);
            ms %= size;
        }
    }

    return result.join(' ') || '0s';
}

function getTargetId(input) {
    if (!input) return null;

    const mention = input.match(/^<@!?(\d{17,20})>$/);
    if (mention) return mention[1];

    return /^\d{17,20}$/.test(input) ? input : null;
}

function errorEmbed(message) {
    return new EmbedBuilder()
        .setColor(ERROR_COLOR)
        .setDescription(`${WARNING} ${message}`);
}

function helpEmbed(client) {
    return new EmbedBuilder()
        .setColor(SUCCESS_COLOR)
        .setAuthor({
            name: 'Jurukai Help',
            iconURL: client.user.displayAvatarURL({ size: 128 })
        })
        .setTitle('Command: timeout')
        .setDescription('Temporarily prevent a server member from communicating.')
        .addFields({
            name: 'Usage',
            value: [
                '`,timeout @user <duration> [reason]`',
                '`,timeout userID <duration> [reason]`',
                '',
                '**Example:**',
                '`,timeout @user 10m Spamming`',
                '',
                '**Durations:** `30s`, `5m`, `2h`, `1d`, `1w`',
                '**Maximum:** `28 days`'
            ].join('\n')
        });
}

export default {
    name: 'timeout',
    aliases: [],
    cooldown: 3,
    requiredPermission: PermissionFlagsBits.ModerateMembers,
    description: 'Timeout a server member.',
    usage: ',timeout @user <duration> [reason]',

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
            return message.reply({
                embeds: [errorEmbed(
                    'Invalid user. Mention a member or provide their user ID.'
                )]
            });
        }

        const duration = parseDuration(args[1]);

        if (!duration) {
            return message.reply({
                embeds: [errorEmbed(
                    'Invalid duration. Use `30s`, `5m`, `2h`, `1d`, or `1w`. Maximum: `28d`.'
                )]
            });
        }

        if (
            message.author.id !== guild.ownerId &&
            !message.member.permissions.has(PermissionFlagsBits.ModerateMembers)
        ) {
            return message.reply({
                embeds: [errorEmbed(
                    'You need the `Moderate Members` permission.'
                )]
            });
        }

        if (targetId === message.author.id) {
            return message.reply({
                embeds: [errorEmbed('You cannot timeout yourself.')]
            });
        }

        if (targetId === guild.ownerId) {
            return message.reply({
                embeds: [errorEmbed('You cannot timeout the server owner.')]
            });
        }

        if (targetId === client.user.id) {
            return message.reply({
                embeds: [errorEmbed('You cannot timeout me.')]
            });
        }

        const target = await guild.members.fetch(targetId).catch(() => null);

        if (!target) {
            return message.reply({
                embeds: [errorEmbed(
                    "I couldn't find that member in this server."
                )]
            });
        }

        const botMember = guild.members.me;

        if (
            !botMember ||
            !botMember.permissions.has(PermissionFlagsBits.ModerateMembers)
        ) {
            return message.reply({
                embeds: [errorEmbed(
                    'I need the `Moderate Members` permission.'
                )]
            });
        }

        if (
            target.roles.highest.comparePositionTo(botMember.roles.highest) >= 0
        ) {
            return message.reply({
                embeds: [errorEmbed(
                    'I cannot timeout someone with an equal or higher role than mine.'
                )]
            });
        }

        if (
            message.author.id !== guild.ownerId &&
            target.roles.highest.comparePositionTo(message.member.roles.highest) >= 0
        ) {
            return message.reply({
                embeds: [errorEmbed(
                    'You cannot timeout someone with an equal or higher role.'
                )]
            });
        }

        const reason = args.slice(2).join(' ').trim() || 'No reason provided';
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
                return message.reply({
                    embeds: [errorEmbed(
                        "I don't have permission to timeout that member."
                    )]
                });
            }

            return message.reply({
                embeds: [errorEmbed(
                    'The timeout could not be completed. Check my permissions and try again.'
                )]
            });
        }

        const dmEmbed = new EmbedBuilder()
            .setColor(ERROR_COLOR)
            .setTitle('You have been timed out')
            .setDescription(
                `You have been timed out in **${guild.name}**.`
            )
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

        let dmSent = true;

        try {
            await target.send({ embeds: [dmEmbed] });
        } catch {
            dmSent = false;
        }

        if (!dmSent) {
            console.warn(`[TIMEOUT] Could not DM ${target.user.tag}.`);
        }

        return message.channel.send(APPROVE);
    }
};
