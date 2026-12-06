
import { Events, AuditLogEvent } from 'discord.js';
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
            if (!await isHardbanned(guild.id, userId)) return;

            await wait(1500);

            const auditLogs = await guild.fetchAuditLogs({
                type: AuditLogEvent.MemberBanRemove,
                limit: 10
            });

            const entry = auditLogs.entries.find(entry =>
                entry.target?.id === userId &&
                Date.now() - entry.createdTimestamp < 15000
            );

            const executorId = entry?.executor?.id;

            // Allow the server owner or Jurukai's owner-authorized command.
            if (
                executorId === guild.ownerId ||
                executorId === client.user.id
            ) {
                await removeHardban(guild.id, userId);

                console.log(
                    `[HARDBAN] Authorized unban: ${userId} in ${guild.id}.`
                );

                return;
            }

            // Re-ban unauthorized manual unbans.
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
