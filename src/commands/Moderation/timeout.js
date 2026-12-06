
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

    return Number.isFinite(duration) && duration > 0 && duration <= MAX_TIMEOUT
        ? duration
        : null;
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

            const botMember = message.guild.members.me;
            if (!botMember) return;

            const target =
                message.mentions.members.first() ||
                (args[0] ? await message.guild.members.fetch(args[0]).catch(() => null) : null);

            if (!target) {
                console.warn('[TIMEOUT] Target member not found.');
                return;
            }

            const duration = parseDuration(args[1]);
            if (!duration) {
                console.warn('[TIMEOUT] Invalid duration.');
                return;
            }

            const permissions = botMember.permissions.toArray();

            console.log('[TIMEOUT] Diagnostic:', {
                guild: message.guild.id,
                bot: client.user.id,
                target: target.id,
                botAdministrator: botMember.permissions.has('Administrator'),
                botModerateMembers: botMember.permissions.has('ModerateMembers'),
                botRole: botMember.roles.highest.name,
                botRolePosition: botMember.roles.highest.position,
                targetRole: target.roles.highest.name,
                targetRolePosition: target.roles.highest.position,
                botHasAdministrator: permissions.includes('Administrator'),
                targetIsOwner: target.id === message.guild.ownerId
            });

            const hasPermission =
                message.member.id === message.guild.ownerId ||
                message.member.permissions.has('ModerateMembers');

            if (!hasPermission) return;
            if (target.id === message.author.id) return;
            if (target.id === message.guild.ownerId) return;
            if (target.id === client.user.id) return;

            if (!botMember.permissions.has('ModerateMembers')) return;
            if (target.roles.highest.position >= botMember.roles.highest.position) return;

            if (
                message.member.id !== message.guild.ownerId &&
                target.roles.highest.position >= message.member.roles.highest.position
            ) return;

            await target.timeout(
                duration,
                args.slice(2).join(' ') || 'No reason provided'
            );
        } catch (error) {
            console.error('[TIMEOUT] Command failed:', error);
        }
    }
};
