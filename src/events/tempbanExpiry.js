
import { Events } from 'discord.js';
import {
    getExpiredTempBans,
    removeTempBan
} from '../database/tempban.js';

export default {
    name: Events.ClientReady,
    once: true,

    async execute(client) {
        async function processExpiredBans() {
            let expired;

            try {
                expired = await getExpiredTempBans();
            } catch (error) {
                console.error('[TEMPBAN] Could not retrieve expired bans:', error);
                return;
            }

            for (const entry of expired) {
                const guild = client.guilds.cache.get(entry.guild_id);

                if (!guild) continue;

                try {
                    await guild.bans.remove(
                        entry.user_id,
                        'Temporary ban duration expired.'
                    );

                    await removeTempBan(
                        entry.guild_id,
                        entry.user_id
                    );

                    console.log(
                        `[TEMPBAN] Automatically unbanned ${entry.user_id}.`
                    );

                } catch (error) {
                    if (error.code === 10026) {
                        await removeTempBan(
                            entry.guild_id,
                            entry.user_id
                        ).catch(console.error);

                        continue;
                    }

                    console.error('[TEMPBAN] Expiration error:', error);
                }
            }
        }

        await processExpiredBans();

        const timer = setInterval(processExpiredBans, 30000);
        timer.unref?.();

        console.log('[JURUKAI] Temporary ban expiration handler started.');
    }
};
