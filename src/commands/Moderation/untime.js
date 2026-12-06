
export default {
    name: 'untime',
    aliases: ['uto'],
    description: 'Remove a member timeout.',
    usage: ',untime @user',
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

            const botMember = message.guild.members.me;
            if (!botMember) return;

            if (!botMember.permissions.has('ModerateMembers')) return;
            if (target.roles.highest.position >= botMember.roles.highest.position) return;

            if (
                message.member.id !== message.guild.ownerId &&
                target.roles.highest.position >= message.member.roles.highest.position
            ) return;

            if (!target.isCommunicationDisabled()) return;

            await target.timeout(null, 'Timeout removed');
        } catch (error) {
            console.error('[UNTIME] Command failed:', error);
        }
    }
};
