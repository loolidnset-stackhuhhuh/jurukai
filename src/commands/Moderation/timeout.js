
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';

const WARNING = '<:warning:1562130172004540439>';
const APPROVE = '<:approve:1562121487165558947>';

const SUCCESS_COLOR = 0x282A2E;
const DENY_COLOR = 0xED4245;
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

function buildHelp(client) {
    return new EmbedBuilder()
        .setColor(SUCCESS_COLOR)
        .setAuthor({
            name: 'Jurukai Help',
            iconURL: client.user.displayAvatarURL({ size: 128 })
        })
        .setTitle('Command: timeout')
        .setDescription('Temporarily prevent a server member from communicating.')
        .addFields({
            name: ' ',
            value: [
                'Syntax: ,timeout @user <duration> [reason]',
                'Example: ,timeout @user 10m Spamming',
                'Durations: 30s, 5m, 2h, 1d, 1w',
                'Maximum duration: 28 days'
            ].map(line => `\`${line}\``).join('\n')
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
                embeds: [buildHelp(client)]
            });
        }

        const targetId = getTargetId(args[0]);

        if (!targetId) {
            return message.reply(
                `${WARNING} Usage: \`,timeout @user <duration> [reason]\``
            );
        }

        const duration = parseDuration(args[1]);

        if (!duration) {
            return message.reply(
                `${WARNING} Invalid duration. Use \`30s\`, \`5m\`, \`2h\`, \`1d\` or \`1w\`. Maximum: \`28d\`.`
            );
        }

        if (
            message.author.id !== guild.ownerId &&
            !message.member.permissions.has(PermissionFlagsBits.ModerateMembers)
        ) {
            return message.reply(
                `${WARNING} You need the \`Moderate Members\` permission.`
            );
        }

        if (targetId === message.author.id) {
            return message.reply(`${WARNING} You cannot timeout yourself.`);
        }

        if (targetId === guild.ownerId) {
            return message.reply(`${WARNING} You cannot timeout the server owner.`);
        }

        if (targetId === client.user.id) {
            return message.reply(`${WARNING} You cannot timeout me.`);
        }

        const target = await guild.members.fetch(targetId).catch(() => null);

        if (!target) {
            return message.reply(
                `${WARNING} I couldn't find that member in this server.`
            );
        }

        const botMember = guild.members.me;

        if (!botMember ||
            !botMember.permissions.has(PermissionFlagsBits.ModerateMembers)) {
            return message.reply(
                `${WARNING} I need the \`Moderate Members\` permission.`
            );
        }

        if (
            target.roles.highest.comparePositionTo(botMember.roles.highest) >= 0
        ) {
            return message.reply(
                `${WARNING} I cannot timeout someone with an equal or higher role than mine.`
            );
        }

        if (
            message.author.id !== guild.ownerId &&
            target.roles.highest.comparePositionTo(message.member.roles.highest) >= 0
        ) {
            return message.reply(
                `${WARNING} You cannot timeout someone with an equal or higher role.`
            );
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
                return message.reply(
                    `${WARNING} I don't have permission to timeout that member.`
                );
            }

            return message.reply(
                `${WARNING} The timeout could not be completed. Check my permissions and try again.`
            );
        }

        const dmEmbed = new EmbedBuilder()
            .setColor(DENY_COLOR)
            .setTitle('You have been timed out')
            .setDescription(
                `You have been timed out in **${guild.name}**.`
            )
            .setThumbnail(guild.iconURL({ size: 256 }) || null)
            .addFields(
                {
                    name: 'Moderator',
                    value: message.author.tag,
                    inline: false
                },
                {
                    name: 'Duration',
                    value: durationText,
                    inline: false
                },
                {
                    name: 'Reason',
                    value: safeReason,
                    inline: false
                }
            )
            .setFooter({
                text: 'If you would like to dispute this punishment, contact a staff member.'
            })
            .setTimestamp();

        let dmSent = true;

        try {
            await target.send({ embeds: [dmEmbed] });
        } catch {
            dmSent = false;
        }

        const response = new EmbedBuilder()
            .setColor(SUCCESS_COLOR)
            .setDescription(
                `${APPROVE} **${target.user.tag}** has been timed out for **${durationText}**.\n**Reason:** ${safeReason}` +
                (dmSent
                    ? ''
                    : `\n\n${WARNING} I couldn't deliver the timeout DM.`)
            );

        return message.channel.send({
            embeds: [response]
        });
    }
};
