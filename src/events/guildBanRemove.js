
import { Events, AuditLogEvent, PermissionFlagsBits } from 'discord.js';
import {
    isHardbanned,
    removeHardban
} from '../database/hardban.js';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export default {
    name: Events.GuildBanRemove,

    async execute(ban, client) {
        const guild = ban.guild;
        const userId = ban.user.id;

        try {
            const hardbanned = await isHardbanned(
                guild.id,
                userId
            );

            if (!hardbanned) return;

            // Give Discord time to update its audit log.
            await wait(1500);

            const auditLogs = await guild.fetchAuditLogs({
                type: AuditLogEvent.MemberBanRemove,
                limit: 10
            });

            const entry = auditLogs.entries.find(entry =>
                entry.target?.id === userId &&
                Date.now() - entry.createdTimestamp < 15000
            );

            // Only the server owner may remove a hardban.
            if (entry?.executor?.id === guild.ownerId) {
                await removeHardban(guild.id, userId);

                console.log(
                    `[HARDBAN] Owner unbanned ${userId} in ${guild.id}.`
                );

                return;
            }

            // Reapply the hardban if the actor isn't the owner
            // or Discord's audit log cannot identify the actor.
            await guild.bans.create(userId, {
                reason: 'Unauthorized hardban removal attempt.'
            });

            console.log(
                `[HARDBAN] Re-banned ${userId} in ${guild.id}.`
            );

        } catch (error) {
            console.error('[HARDBAN] Unban protection failed:', error);
        }
    }
};
