
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';

const APPROVE = '<:approve:1562121487165558947>';
const WARNING = '<:warning:1562130172004540439>';
const LOADING = '<a:loading:1579056603301154826>';

const SUCCESS_COLOR = 0x57F287;
const WARNING_COLOR = 0xFEE75C;
const DENY_COLOR = 0xED4245;
const LOADING_COLOR = 0xA9A9A9;
const HELP_COLOR = 0x282A2E;

function response(description, color) {
    return new EmbedBuilder()
        .setColor(color)
        .setDescription(description);
}

function buildHelp(client) {
    return new EmbedBuilder()
        .setColor(HELP_COLOR)
        .setAuthor({
            name: 'Jurukai Help',
            iconURL: client.user.displayAvatarURL({ size: 128 })
        })
        .setTitle('Command: roleall')
        .setDescription('Give a role to every server member, including bots.')
        .addFields({
            name: ' ',
            value: '```Syntax: ,roleall @role\nSyntax: ,roleall ROLE_ID\nSyntax: ,roleall role name\n\nExample: ,roleall Community```',
            inline: false
        })
        .setFooter({ text: 'Jurukai Help' });
}

function findRole(guild, query) {
    const normalized = query.toLowerCase().trim().replace(/\s+/g, ' ');

    const exact = guild.roles.cache.filter(role =>
        role.name.toLowerCase().trim().replace(/\s+/g, ' ') === normalized
    );

    if (exact.size === 1) return { role: exact.first() };
    if (exact.size > 1) return { ambiguous: true };

    const partial = guild.roles.cache.filter(role =>
        role.name.toLowerCase().includes(normalized)
    );

    if (partial.size === 1) return { role: partial.first() };
    if (partial.size > 1) return { ambiguous: true };

    return { role: null };
}

function progressEmbed(role, completed, total, failed) {
    const percentage = total === 0
        ? 100
        : Math.floor((completed / total) * 100);

    return new EmbedBuilder()
        .setColor(LOADING_COLOR)
        .setDescription(
            `${LOADING} **Assigning role...**\n\n` +
            `Role: ${role}\n` +
            `Progress: **${completed.toLocaleString()} / ${total.toLocaleString()}**\n` +
            `Successfully assigned: **${(completed - failed).toLocaleString()}**\n` +
            `Failed: **${failed.toLocaleString()}**\n` +
            `Progress: **${percentage}%**`
        );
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
                    response(
                        `${WARNING} <@${message.author.id}>: You're **missing** the permission: **Manage roles**`,
                        WARNING_COLOR
                    )
                ]
            });
        }

        if (!args.length) {
            return message.channel.send({
                embeds: [buildHelp(client)]
            });
        }

        const mentionedRole = message.mentions.roles.first();
        let role;

        if (mentionedRole) {
            role = mentionedRole;
        } else {
            const query = args.join(' ');

            if (/^\d{17,20}$/.test(query)) {
                role = await guild.roles.fetch(query).catch(() => null);
            } else {
                const result = findRole(guild, query);

                if (result.ambiguous) {
                    return message.channel.send({
                        embeds: [
                            response(
                                `${WARNING} Multiple roles match **${query}**. Use the complete role name or ID.`,
                                WARNING_COLOR
                            )
                        ]
                    });
                }

                role = result.role;
            }
        }

        if (!role || role.id === guild.id || role.managed) {
            return message.channel.send({
                embeds: [
                    response(`${WARNING} I couldn't find a valid assignable role.`, WARNING_COLOR)
                ]
            });
        }

        const botMember = guild.members.me;

        if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
            return message.channel.send({
                embeds: [
                    response(`${WARNING} I need the **Manage roles** permission.`, DENY_COLOR)
                ]
            });
        }

        if (role.position >= botMember.roles.highest.position) {
            return message.channel.send({
                embeds: [
                    response(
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
                    response(
                        `${WARNING} You cannot manage a role equal to or higher than your highest role.`,
                        DENY_COLOR
                    )
                ]
            });
        }

        let members;

        try {
            members = await guild.members.fetch();
        } catch (error) {
            console.error('[JURUMI] Roleall member fetch failed:', error);

            return message.channel.send({
                embeds: [
                    response(
                        `${WARNING} I couldn't retrieve the server members. Please try again later.`,
                        DENY_COLOR
                    )
                ]
            });
        }

        const targets = members.filter(member =>
            !member.roles.cache.has(role.id)
        );

        const total = targets.size;

        if (total === 0) {
            return message.channel.send({
                embeds: [
                    response(
                        `${WARNING} Everyone already has ${role}.`,
                        WARNING_COLOR
                    )
                ],
                allowedMentions: { parse: [] }
            });
        }

        const loadingMessage = await message.channel.send({
            embeds: [progressEmbed(role, 0, total, 0)],
            allowedMentions: { parse: [] }
        });

        let completed = 0;
        let failed = 0;

        const entries = [...targets.values()];
        const batchSize = 5;

        for (let i = 0; i < entries.length; i += batchSize) {
            const batch = entries.slice(i, i + batchSize);

            const results = await Promise.allSettled(
                batch.map(member =>
                    member.roles.add(
                        role,
                        `Role assigned to all members by ${message.author.tag}`
                    )
                )
            );

            for (const result of results) {
                completed++;

                if (result.status === 'rejected') {
                    failed++;
                    console.error('[JURUMI] Roleall assignment failed:', result.reason);
                }
            }

            await loadingMessage.edit({
                embeds: [progressEmbed(role, completed, total, failed)],
                allowedMentions: { parse: [] }
            }).catch(() => null);

            if (i + batchSize < entries.length) {
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }

        await loadingMessage.delete().catch(() => null);

        const successful = completed - failed;

        return message.channel.send({
            embeds: [
                response(
                    `${APPROVE} Successfully gave ${role} to **${successful.toLocaleString()}** members.` +
                    (failed > 0
                        ? `\n${WARNING} Failed to assign the role to **${failed.toLocaleString()}** members.`
                        : ''),
                    failed > 0 ? WARNING_COLOR : SUCCESS_COLOR
                )
            ],
            allowedMentions: { parse: [] }
        });
    }
};
