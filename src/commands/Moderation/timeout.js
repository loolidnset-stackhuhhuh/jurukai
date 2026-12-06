
const MAX_TIMEOUT = 28 * 24 * 60 * 60 * 1000;

function parseDuration(value) {
    const match = value?.match(/^(\d+)(s|m|h|d|w)$/i);
    if (!match) return null;

    const amount = Number(match[1]);
    const units = {
        s: 1000,
        m: 60 * 1000,
        h: 60 * 60 * 1000,
        d: 24 * 60 * 60 * 1000,
        w: 7 * 24 * 60 * 60 * 1000
    };

    const duration = amount * units[match[2].toLowerCase()];

    if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_TIMEOUT) {
        return null;
    }

    return duration;
}

export default {
    name: 'timeout',
    aliases: [],
    description: 'Timeout a server member.',
    usage: ',timeout @user <duration> [reason]',
    handlesPermissions: true,

    async execute(client, message, args) {
        try {
            if (!message.guild || !message.member) return;

            const hasPermission =
                message.member.id === message.guild.ownerId ||
                message.member.permissions.has('ModerateMembers');

            if (!hasPermission) return;

            const target =
                message.mentions.members.first() ||
                (args[0] ? await message.guild.members.fetch(args[0]).catch(() => null) : null);

            if (!target) return;
            if (target.id === message.author.id) return;
            if (target.id === message.guild.ownerId) return;
            if (target.id === client.user.id) return;

            const duration = parseDuration(args[1]);
            if (!duration) return;

            const botMember = message.guild.members.me;
            if (!botMember) return;

            if (!botMember.permissions.has('ModerateMembers')) return;
            if (target.roles.highest.position >= botMember.roles.highest.position) return;

            if (
                message.member.id !== message.guild.ownerId &&
                target.roles.highest.position >= message.member.roles.highest.position
            ) return;

            const reason = args.slice(2).join(' ') || 'No reason provided';

            await target.timeout(duration, reason);
        } catch (error) {
            console.error('[TIMEOUT] Command failed:', error);
        }
    }
};
