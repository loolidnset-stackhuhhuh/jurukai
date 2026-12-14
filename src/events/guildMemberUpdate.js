
import { Events, AuditLogEvent } from 'discord.js';

import {
    sendLog,
    createLogEmbed
} from '../services/loggingService.js';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function getModerator(guild, memberId, actionType) {
    try {
        const logs = await guild.fetchAuditLogs({
            type: actionType,
            limit: 10
        });

        const entry = logs.entries.find(entry =>
            entry.target?.id === memberId &&
            entry.executor &&
            Date.now() - entry.createdTimestamp < 15000
        );

        return entry || null;
    } catch (error) {
        console.error('[JURUKAI LOGGING] Failed to fetch member audit logs:', error);
        return null;
    }
}

function formatRoles(roles) {
    if (!roles.length) return 'None';

    const formatted = roles.map(role =>
        `${role.name} (\`${role.id}\`)`
    );

    const result = formatted.join('\n');

    return result.length > 1000
        ? `${result.slice(0, 997)}...`
        : result;
}

export default {
    name: Events.GuildMemberUpdate,

    async execute(oldMember, newMember) {
        try {
            const guild = newMember.guild;

            const oldNickname = oldMember.nickname;
            const newNickname = newMember.nickname;

            const nicknameChanged = oldNickname !== newNickname;

            const oldRoleIds = new Set(oldMember.roles.cache.keys());
            const newRoleIds = new Set(newMember.roles.cache.keys());

            const addedRoles = newMember.roles.cache.filter(
                role => !oldRoleIds.has(role.id) && role.id !== guild.id
            );

            const removedRoles = oldMember.roles.cache.filter(
                role => !newRoleIds.has(role.id) && role.id !== guild.id
            );

            const rolesChanged =
                addedRoles.size > 0 || removedRoles.size > 0;

            if (!nicknameChanged && !rolesChanged) return;

            await wait(800);

            let auditEntry = null;

            if (rolesChanged) {
                auditEntry = await getModerator(
                    guild,
                    newMember.id,
                    AuditLogEvent.MemberRoleUpdate
                );
            }

            if (!auditEntry && nicknameChanged) {
                auditEntry = await getModerator(
                    guild,
                    newMember.id,
                    AuditLogEvent.MemberUpdate
                );
            }

            const moderator = auditEntry?.executor;

            const fields = [
                {
                    name: 'Member',
                    value: `${newMember.user.tag}\n\`${newMember.id}\``,
                    inline: true
                },
                {
                    name: 'Moderator',
                    value: moderator
                        ? `${moderator.tag}\n\`${moderator.id}\``
                        : 'Unknown / unavailable',
                    inline: true
                }
            ];

            if (nicknameChanged) {
                fields.push({
                    name: 'Previous Nickname',
                    value: oldNickname || 'No nickname',
                    inline: true
                });

                fields.push({
                    name: 'New Nickname',
                    value: newNickname || 'No nickname',
                    inline: true
                });
            }

            if (addedRoles.size) {
                fields.push({
                    name: 'Roles Added',
                    value: formatRoles([...addedRoles.values()])
                });
            }

            if (removedRoles.size) {
                fields.push({
                    name: 'Roles Removed',
                    value: formatRoles([...removedRoles.values()])
                });
            }

            if (auditEntry?.reason) {
                fields.push({
                    name: 'Reason',
                    value: auditEntry.reason
                });
            }

            await sendLog(
                newMember.client,
                guild,
                createLogEmbed(
                    'Member Updated',
                    `Changes detected for **${newMember.user.tag}**.`,
                    fields
                )
            );

            console.log(
                `[JURUKAI LOGGING] Member update detected for ${newMember.user.tag} in ${guild.name}.`
            );

        } catch (error) {
            console.error(
                '[JURUKAI LOGGING] Member update logging failed:',
                error
            );
        }
    }
};
