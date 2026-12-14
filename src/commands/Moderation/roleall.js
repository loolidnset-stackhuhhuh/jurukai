
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';

const APPROVE = '<:approve:1562121487165558947>';
const WARNING = '<:warning:1562130172004540439>';
const LOADING = '<a:loading:1579056603301154826>';

const SUCCESS_COLOR = 0x57F287;
const WARNING_COLOR = 0xFEE75C;
const DENY_COLOR = 0xED4245;
const LOADING_COLOR = 0xA9A9A9;

function makeEmbed(description, color) {
    if (color === DENY_COLOR) {
        description = description.replace(WARNING, '<:deny:1562121610813513871>');
    }

    return new EmbedBuilder()
        .setColor(color)
        .setDescription(description);
}

export default {
    name: 'roleall',
    aliases: [],
    cooldown: 10,
    handlesPermissions: true,

    async execute(client, message, args) {
        const guild = message.guild;

        if (
            message.author.id !== guild.ownerId &&
            !message.member.permissions.has(PermissionFlagsBits.ManageRoles)
        ) {
            return message.channel.send({
                embeds: [
                    makeEmbed(
                        `${WARNING} <@${message.author.id}>: You're **missing** the permission: **Manage roles**`,
                        WARNING_COLOR
                    )
                ]
            });
        }

        const roleMention = message.mentions.roles.first();
        const roleQuery = args.join(' ').replace(/<@&\d+>/g, '').trim();

        let role = roleMention;

        if (!role && roleQuery) {
            if (/^\d{17,20}$/.test(roleQuery)) {
                role = await guild.roles.fetch(roleQuery).catch(() => null);
            } else {
                const matches = guild.roles.cache.filter(
                    r => r.name.toLowerCase() === roleQuery.toLowerCase()
                );

                if (matches.size === 1) role = matches.first();
            }
        }

        if (!role) {
            return message.channel.send({
                embeds: [
                    makeEmbed(
                        `${WARNING} Please provide a valid role mention, ID, or exact role name.`,
                        WARNING_COLOR
                    )
                ]
            });
        }

        if (role.id === guild.id || role.managed) {
            return message.channel.send({
                embeds: [
                    makeEmbed(`${WARNING} That role cannot be assigned.`, WARNING_COLOR)
                ]
            });
        }

        const botMember = guild.members.me;

        if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
            return message.channel.send({
                embeds: [
                    makeEmbed(`${WARNING} I need the **Manage roles** permission.`, DENY_COLOR)
                ]
            });
        }

        if (role.position >= botMember.roles.highest.position) {
            return message.channel.send({
                embeds: [
                    makeEmbed(
                        `${WARNING} I cannot manage that role. Move my highest role above it.`,
                        DENY_COLOR
                    )
                ]
            });
        }

        if (
            message.author.id !== guild.ownerId &&
            role.position >= message.member.roles.highest.position
        ) {
            return message.channel.send({
                embeds: [
                    makeEmbed(
                        `${WARNING} You cannot manage a role equal to or higher than your highest role.`,
                        DENY_COLOR
                    )
                ]
            });
        }

        let loadingMessage;

        try {
            loadingMessage = await message.channel.send({
                embeds: [
                    makeEmbed(
                        `${LOADING} **Assigning ${role} to server members...**\n\nPreparing member list...`,
                        LOADING_COLOR
                    )
                ],
                allowedMentions: { parse: [] }
            });

            const members = await guild.members.fetch();
            const targets = [...members.values()].filter(
                member => !member.roles.cache.has(role.id)
            );

            const total = targets.length;

            if (total === 0) {
                await loadingMessage.edit({
                    embeds: [
                        makeEmbed(
                            `${APPROVE} Everyone already has ${role}.`,
                            SUCCESS_COLOR
                        )
                    ]
                });
                return;
            }

            let completed = 0;
            let succeeded = 0;
            let failed = 0;

            for (let i = 0; i < targets.length; i += 5) {
                const batch = targets.slice(i, i + 5);

                const results = await Promise.allSettled(
                    batch.map(member =>
                        member.roles.add(role, `Role all command by ${message.author.tag}`)
                    )
                );

                for (const result of results) {
                    if (result.status === 'fulfilled') {
                        succeeded++;
                    } else {
                        failed++;
                        console.error('[JURUMI] Role all assignment failed:', result.reason);
                    }
                    completed++;
                }

                const percentage = Math.floor((completed / total) * 100);

                await loadingMessage.edit({
                    embeds: [
                        makeEmbed(
                            `${LOADING} **Assigning ${role} to server members...**\n\n` +
                            `**Progress:** ${completed}/${total} (${percentage}%)\n` +
                            `**Successful:** ${succeeded}\n` +
                            `**Failed:** ${failed}`,
                            LOADING_COLOR
                        )
                    ],
                    allowedMentions: { parse: [] }
                }).catch(() => null);

                if (i + 5 < targets.length) {
                    await new Promise(resolve => setTimeout(resolve, 1000));
                }
            }

            const finalColor = failed > 0 ? WARNING_COLOR : SUCCESS_COLOR;
const finalEmoji = failed > 0 ? WARNING : APPROVE;

            await loadingMessage.edit({
                embeds: [
                    makeEmbed(
                        ` ${finalEmoji} **Role assignment completed.**\n\n` +
                        `**Role:** ${role}\n` +
                        `**Successful:** ${succeeded}\n` +
                        `**Failed:** ${failed}\n` +
                        `**Total processed:** ${completed}`,
                        finalColor
                    )
                ],
                allowedMentions: { parse: [] }
            });

        } catch (error) {
            console.error('[JURUMI] Role all command failed:', error);

            const errorEmbed = makeEmbed(
                `${WARNING} I couldn't finish assigning that role. Check my permissions and try again.`,
                DENY_COLOR
            );

            if (loadingMessage) {
                await loadingMessage.edit({ embeds: [errorEmbed] }).catch(() => null);
            } else {
                await message.channel.send({ embeds: [errorEmbed] });
            }
        }
    }
};
