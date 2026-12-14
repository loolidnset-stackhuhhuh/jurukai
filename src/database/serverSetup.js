
import { getDatabase } from './connection.js';

export async function initializeServerSetupDatabase() {
    const db = getDatabase();

    await db.query(`
        CREATE TABLE IF NOT EXISTS server_setup (
            guild_id VARCHAR(20) PRIMARY KEY,
            jail_role_id VARCHAR(20),
            jail_channel_id VARCHAR(20),
            logs_channel_id VARCHAR(20),
            updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );
    `);

    console.log('[JURUKAI] Server setup database initialized.');
}

export async function getServerSetup(guildId) {
    const db = getDatabase();

    const result = await db.query(
        'SELECT * FROM server_setup WHERE guild_id = $1',
        [guildId]
    );

    return result.rows[0] || null;
}

export async function saveServerSetup(guildId, settings) {
    const db = getDatabase();

    await db.query(`
        INSERT INTO server_setup (
            guild_id,
            jail_role_id,
            jail_channel_id,
            logs_channel_id,
            updated_at
        )
        VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
        ON CONFLICT (guild_id)
        DO UPDATE SET
            jail_role_id = EXCLUDED.jail_role_id,
            jail_channel_id = EXCLUDED.jail_channel_id,
            logs_channel_id = EXCLUDED.logs_channel_id,
            updated_at = CURRENT_TIMESTAMP
    `, [
        guildId,
        settings.jailRoleId,
        settings.jailChannelId,
        settings.logsChannelId
    ]);
}
