import { getDatabase } from './connection.js';

export async function initializeAutoRoleDatabase() {
    const db = getDatabase();

    await db.query(`
        CREATE TABLE IF NOT EXISTS autoroles (
            guild_id VARCHAR(20) NOT NULL,
            role_id VARCHAR(20) NOT NULL,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (guild_id, role_id)
        );
    `);

    // Migrate existing databases from one autorole to multiple.
    await db.query(`
        ALTER TABLE autoroles
        DROP CONSTRAINT IF EXISTS autoroles_pkey;
    `);

    await db.query(`
        ALTER TABLE autoroles
        ADD CONSTRAINT autoroles_pkey
        PRIMARY KEY (guild_id, role_id);
    `);

    console.log('[JURUMI] Autorole database initialized.');
}

export async function setAutoRole(guildId, roleId) {
    const db = getDatabase();

    await db.query(`
        INSERT INTO autoroles (guild_id, role_id)
        VALUES ($1, $2)
        ON CONFLICT (guild_id, role_id) DO NOTHING;
    `, [guildId, roleId]);
}

export async function getAutoRole(guildId) {
    const db = getDatabase();

    const result = await db.query(
        `SELECT role_id FROM autoroles
         WHERE guild_id = $1
         ORDER BY created_at ASC`,
        [guildId]
    );

    return result.rows.map(row => row.role_id);
}

export async function removeAutoRole(guildId, roleId = null) {
    const db = getDatabase();

    if (roleId) {
        await db.query(
            'DELETE FROM autoroles WHERE guild_id = $1 AND role_id = $2',
            [guildId, roleId]
        );
        return;
    }

    await db.query(
        'DELETE FROM autoroles WHERE guild_id = $1',
        [guildId]
    );
}
